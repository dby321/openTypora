<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppIcon from '../AppIcon.vue'
import { showToast } from '../../composables/useToast'
import {
  addDaysKey,
  addMonthsKey,
  formatDateKey,
  parseDateKey,
  todayKey,
  weekdayIndex,
} from '../../plugins/dateKey'
import {
  CALENDAR_COLORS,
  CALENDAR_COLOR_LABELS,
  CALENDAR_STORAGE_KEY,
  CALENDAR_WEEKDAYS,
  addCalendarEvent,
  buildMonthGrid,
  compareEventsForDay,
  dateHeading,
  filterCalendarEvents,
  isEventOverdue,
  monthTitle,
  parseCalendarStorage,
  removeCalendarEvent,
  serializeCalendarStorage,
  shiftMonth,
  splitAgendaGroups,
  toggleCalendarEvent,
  updateCalendarEvent,
  weekdayName,
  type CalendarCell,
  type CalendarColor,
  type CalendarEvent,
  type CalendarStatusFilter,
} from '../../plugins/calendar'

const events = ref<CalendarEvent[]>(loadEvents())
const viewMode = ref<'month' | 'agenda'>('month')
const today = ref(todayKey())
const initialDate = parseDateKey(today.value) ?? new Date()
const viewYear = ref(initialDate.getFullYear())
const viewMonth = ref(initialDate.getMonth())
const selectedDate = ref(today.value)

const draftText = ref('')
const draftTime = ref('')
const draftColor = ref<CalendarColor>('indigo')

const editingId = ref<string | null>(null)
const editText = ref('')
const editTime = ref('')
const editColor = ref<CalendarColor>('indigo')
const editNote = ref('')
const editInput = ref<HTMLInputElement | null>(null)

const agendaQuery = ref('')
const agendaStatus = ref<CalendarStatusFilter>('all')
const showPast = ref(false)

const gridRef = ref<HTMLElement | null>(null)
const cellEls = new Map<string, HTMLElement>()
const undoState = ref<{ events: CalendarEvent[]; message: string } | null>(null)
let undoTimer: number | null = null
let todayTimer: number | null = null
let storageWarned = false
let applyingExternal = false

const STATUS_FILTERS: Array<{ id: CalendarStatusFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'active', label: '未完成' },
  { id: 'done', label: '已完成' },
]

function loadEvents(): CalendarEvent[] {
  try {
    return parseCalendarStorage(localStorage.getItem(CALENDAR_STORAGE_KEY))
  } catch {
    return []
  }
}

function persistEvents() {
  try {
    localStorage.setItem(CALENDAR_STORAGE_KEY, serializeCalendarStorage(events.value))
  } catch {
    if (!storageWarned) {
      storageWarned = true
      showToast('日历保存失败：本地存储不可用或空间不足', 'error')
    }
  }
}

watch(
  events,
  () => {
    if (applyingExternal) {
      applyingExternal = false
      return
    }
    persistEvents()
  },
  { deep: true },
)

function onStorageChange(event: StorageEvent) {
  if (event.key !== CALENDAR_STORAGE_KEY) return
  applyingExternal = true
  events.value = event.newValue ? parseCalendarStorage(event.newValue) : []
  editingId.value = null
}

const cells = computed(() => buildMonthGrid(viewYear.value, viewMonth.value, today.value))
const tabbableKey = computed(() => {
  if (cells.value.some((cell) => cell.key === selectedDate.value)) return selectedDate.value
  return formatDateKey(new Date(viewYear.value, viewMonth.value, 1))
})

const eventsByDate = computed(() => {
  const map = new Map<string, CalendarEvent[]>()
  for (const event of events.value) {
    const list = map.get(event.date)
    if (list) list.push(event)
    else map.set(event.date, [event])
  }
  for (const list of map.values()) list.sort(compareEventsForDay)
  return map
})

const selectedEvents = computed(() => eventsByDate.value.get(selectedDate.value) ?? [])
const monthEventsCount = computed(() => {
  let count = 0
  for (const event of events.value) {
    const date = parseDateKey(event.date)
    if (date && date.getFullYear() === viewYear.value && date.getMonth() === viewMonth.value) count++
  }
  return count
})

const agendaEvents = computed(() =>
  filterCalendarEvents(events.value, { query: agendaQuery.value, status: agendaStatus.value }),
)
const agendaGroups = computed(() => splitAgendaGroups(agendaEvents.value, today.value))
const upcomingCount = computed(() =>
  agendaGroups.value.upcoming.reduce((sum, group) => sum + group.events.length, 0),
)
const pastCount = computed(() => agendaGroups.value.past.reduce((sum, group) => sum + group.events.length, 0))
const displayedPast = computed(() => {
  const filtered = agendaQuery.value.trim() !== '' || agendaStatus.value !== 'all'
  if (filtered || showPast.value) return agendaGroups.value.past
  return agendaGroups.value.past.slice(0, 3)
})

function cellDots(key: string): CalendarEvent[] {
  return (eventsByDate.value.get(key) ?? []).slice(0, 3)
}

function cellTitle(cell: CalendarCell): string {
  const count = eventsByDate.value.get(cell.key)?.length ?? 0
  if (!count) return ''
  return `${dateHeading(cell.key, today.value)} · ${count} 项日程`
}

function cellAriaLabel(cell: CalendarCell): string {
  const count = eventsByDate.value.get(cell.key)?.length ?? 0
  const parts = [`${cell.key} ${weekdayName(cell.key)}`]
  if (cell.isToday) parts.push('今天')
  if (count > 0) parts.push(`${count} 项日程`)
  return parts.join('，')
}

function changeMonth(delta: number) {
  const next = shiftMonth(viewYear.value, viewMonth.value, delta)
  const current = parseDateKey(selectedDate.value)
  const day = current?.getDate() ?? 1
  const lastDay = new Date(next.year, next.month + 1, 0).getDate()
  viewYear.value = next.year
  viewMonth.value = next.month
  selectedDate.value = formatDateKey(new Date(next.year, next.month, Math.min(day, lastDay)))
}

function selectDate(key: string) {
  selectedDate.value = key
  const date = parseDateKey(key)
  if (date && (date.getFullYear() !== viewYear.value || date.getMonth() !== viewMonth.value)) {
    viewYear.value = date.getFullYear()
    viewMonth.value = date.getMonth()
  }
}

function selectDay(cell: CalendarCell) {
  selectDate(cell.key)
}

function goToday() {
  const key = todayKey()
  today.value = key
  const date = parseDateKey(key) ?? new Date()
  viewYear.value = date.getFullYear()
  viewMonth.value = date.getMonth()
  selectedDate.value = key
  nextTick(() => focusCell(key))
}

function focusCell(key: string) {
  const el = cellEls.get(key) ?? gridRef.value?.querySelector<HTMLElement>(`[data-date="${key}"]`)
  el?.focus()
}

function setCellEl(el: unknown, key: string) {
  if (el instanceof HTMLElement) cellEls.set(key, el)
  else cellEls.delete(key)
}

function onGridKeydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null
  const current = target?.dataset.date
  if (!current) return
  let next: string
  switch (event.key) {
    case 'ArrowLeft':
      next = addDaysKey(current, -1)
      break
    case 'ArrowRight':
      next = addDaysKey(current, 1)
      break
    case 'ArrowUp':
      next = addDaysKey(current, -7)
      break
    case 'ArrowDown':
      next = addDaysKey(current, 7)
      break
    case 'Home':
      next = addDaysKey(current, -weekdayIndex(current))
      break
    case 'End':
      next = addDaysKey(current, 6 - weekdayIndex(current))
      break
    case 'PageUp':
      next = addMonthsKey(current, -1)
      break
    case 'PageDown':
      next = addMonthsKey(current, 1)
      break
    default:
      return
  }
  event.preventDefault()
  selectDate(next)
  nextTick(() => focusCell(next))
}

function jumpToDate(date: string) {
  selectDate(date)
  viewMode.value = 'month'
  nextTick(() => focusCell(date))
}

function addEvent() {
  if (!draftText.value.trim()) return
  events.value = addCalendarEvent(events.value, {
    date: selectedDate.value,
    text: draftText.value,
    time: draftTime.value || null,
    color: draftColor.value,
  })
  draftText.value = ''
  draftTime.value = ''
  draftColor.value = 'indigo'
}

function onToggle(id: string) {
  events.value = toggleCalendarEvent(events.value, id)
}

function rememberUndo(message: string, snapshot: CalendarEvent[]) {
  if (undoTimer !== null) window.clearTimeout(undoTimer)
  undoState.value = { events: snapshot, message }
  undoTimer = window.setTimeout(() => {
    undoState.value = null
    undoTimer = null
  }, 6000)
}

function removeEvent(id: string) {
  const target = events.value.find((item) => item.id === id)
  if (!target) return
  const snapshot = events.value.map((item) => ({ ...item }))
  events.value = removeCalendarEvent(events.value, id)
  if (editingId.value === id) editingId.value = null
  rememberUndo(`已删除日程「${shorten(target.text, 14)}」`, snapshot)
}

function undoLast() {
  if (!undoState.value) return
  events.value = undoState.value.events
  undoState.value = null
  if (undoTimer !== null) {
    window.clearTimeout(undoTimer)
    undoTimer = null
  }
}

function setEditInput(el: unknown) {
  editInput.value = el instanceof HTMLInputElement ? el : null
}

function startEdit(event: CalendarEvent) {
  editingId.value = event.id
  editText.value = event.text
  editTime.value = event.time ?? ''
  editColor.value = event.color
  editNote.value = event.note
  nextTick(() => {
    editInput.value?.focus()
    editInput.value?.select()
  })
}

function saveEdit() {
  const id = editingId.value
  if (!id) return
  if (!editText.value.trim()) {
    showToast('日程内容不能为空', 'info')
    return
  }
  events.value = updateCalendarEvent(events.value, id, {
    text: editText.value,
    time: editTime.value || null,
    color: editColor.value,
    note: editNote.value,
  })
  editingId.value = null
}

function cancelEdit() {
  editingId.value = null
}

function shorten(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…` : text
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
  persistEvents()
})
</script>

<template>
  <div class="cal-panel">
    <div class="cal-top">
      <div class="cal-tabs" role="tablist" aria-label="日历视图">
        <button
          type="button"
          role="tab"
          class="cal-tab"
          :class="{ active: viewMode === 'month' }"
          :aria-selected="viewMode === 'month'"
          @click="viewMode = 'month'"
        >
          月历
        </button>
        <button
          type="button"
          role="tab"
          class="cal-tab"
          :class="{ active: viewMode === 'agenda' }"
          :aria-selected="viewMode === 'agenda'"
          @click="viewMode = 'agenda'"
        >
          日程
        </button>
      </div>
      <span class="cal-total">{{ events.length }} 条日程</span>
    </div>

    <template v-if="viewMode === 'month'">
      <div class="cal-head">
        <button type="button" class="icon-btn cal-nav-btn" title="上个月" aria-label="上个月" @click="changeMonth(-1)">
          <AppIcon name="chevron-left" :size="16" />
        </button>
        <div class="cal-title-wrap">
          <h3 class="cal-title">{{ monthTitle(viewYear, viewMonth) }}</h3>
          <span v-if="monthEventsCount > 0" class="cal-month-count">本月 {{ monthEventsCount }} 项</span>
        </div>
        <button type="button" class="icon-btn cal-nav-btn" title="下个月" aria-label="下个月" @click="changeMonth(1)">
          <AppIcon name="chevron-right" :size="16" />
        </button>
        <button type="button" class="btn-base cal-today-btn" @click="goToday">今天</button>
      </div>

      <div class="cal-weekdays" aria-hidden="true">
        <div v-for="day in CALENDAR_WEEKDAYS" :key="day" class="cal-weekday">{{ day }}</div>
      </div>
      <div
        ref="gridRef"
        class="cal-grid"
        role="grid"
        :aria-label="monthTitle(viewYear, viewMonth)"
        @keydown="onGridKeydown"
      >
        <button
          v-for="cell in cells"
          :key="cell.key"
          :ref="(el) => setCellEl(el, cell.key)"
          type="button"
          role="gridcell"
          class="cal-cell"
          :class="{
            'cal-cell-outside': !cell.inMonth,
            'cal-cell-today': cell.isToday,
            'cal-cell-selected': selectedDate === cell.key,
          }"
          :data-date="cell.key"
          :aria-label="cellAriaLabel(cell)"
          :aria-selected="selectedDate === cell.key"
          :tabindex="tabbableKey === cell.key ? 0 : -1"
          :title="cellTitle(cell)"
          @click="selectDay(cell)"
        >
          <span class="cal-day-num">{{ cell.day }}</span>
          <span v-if="cellDots(cell.key).length > 0" class="cal-dots" aria-hidden="true">
            <i
              v-for="dot in cellDots(cell.key)"
              :key="dot.id"
              class="cal-dot"
              :class="['cal-bg-' + dot.color, { 'cal-dot-done': dot.done }]"
            ></i>
          </span>
        </button>
      </div>

      <div class="cal-day-panel">
        <div class="cal-day-head">
          <div class="min-w-0">
            <div class="cal-day-title">{{ dateHeading(selectedDate, today) }}</div>
            <div class="cal-day-sub">
              {{ selectedEvents.length }} 项日程
              <template v-if="selectedEvents.some((event) => isEventOverdue(event, today))">
                · <b class="cal-overdue">含逾期</b>
              </template>
            </div>
          </div>
        </div>

        <form class="cal-add-form" @submit.prevent="addEvent">
          <div class="cal-add-row">
            <input
              v-model="draftText"
              type="text"
              class="input-base cal-add-input"
              placeholder="添加日程或备注，Enter 保存…"
              aria-label="日程内容"
              maxlength="200"
            />
            <button type="submit" class="btn-base btn-primary cal-add-btn" :disabled="!draftText.trim()">添加</button>
          </div>
          <div class="cal-add-options">
            <label class="cal-opt-field">
              <AppIcon name="clock" :size="13" />
              <input v-model="draftTime" type="time" class="cal-time-input" aria-label="时间（可选）" />
            </label>
            <select v-model="draftColor" class="cal-category-select" aria-label="日程分类">
              <option v-for="color in CALENDAR_COLORS" :key="color" :value="color">
                {{ CALENDAR_COLOR_LABELS[color] }}
              </option>
            </select>
            <span class="cal-hint">时间留空表示全天</span>
          </div>
        </form>

        <div class="cal-event-list">
          <div v-if="selectedEvents.length === 0" class="cal-empty">这一天还没有日程</div>
          <div
            v-for="event in selectedEvents"
            :key="event.id"
            class="cal-event-item"
            :class="{ 'cal-event-done': event.done, 'cal-event-editing': editingId === event.id }"
          >
            <div v-if="editingId === event.id" class="cal-editor">
              <input
                :ref="setEditInput"
                v-model="editText"
                type="text"
                class="input-base cal-editor-input"
                placeholder="日程内容"
                maxlength="200"
                @keydown.enter.prevent="saveEdit"
                @keydown.esc="cancelEdit"
              />
              <div class="cal-editor-grid">
                <label class="cal-opt-field">
                  <AppIcon name="clock" :size="13" />
                  <input v-model="editTime" type="time" class="cal-time-input" aria-label="时间" />
                </label>
                <select v-model="editColor" class="cal-category-select" aria-label="日程分类">
                  <option v-for="color in CALENDAR_COLORS" :key="color" :value="color">
                    {{ CALENDAR_COLOR_LABELS[color] }}
                  </option>
                </select>
              </div>
              <input
                v-model="editNote"
                type="text"
                class="input-base cal-editor-input"
                placeholder="备注（可选）"
                maxlength="500"
                @keydown.enter.prevent="saveEdit"
                @keydown.esc="cancelEdit"
              />
              <div class="cal-editor-actions">
                <button type="button" class="btn-base cal-btn-sm" @click="cancelEdit">取消</button>
                <button type="button" class="btn-base btn-primary cal-btn-sm" @click="saveEdit">保存</button>
              </div>
            </div>
            <div v-else class="cal-event-row">
              <button
                type="button"
                class="cal-check"
                :class="{ done: event.done }"
                :title="event.done ? '标记为未完成' : '标记为已完成'"
                :aria-label="event.done ? '标记为未完成' : '标记为已完成'"
                @click="onToggle(event.id)"
              >
                <AppIcon v-if="event.done" name="check" :size="12" />
              </button>
              <span class="cal-event-bar" :class="'cal-bg-' + event.color"></span>
              <div class="cal-event-main">
                <div class="cal-event-top">
                  <span class="cal-time-badge" :class="{ 'cal-time-empty': !event.time }">{{ event.time ?? '全天' }}</span>
                  <span class="cal-event-text" :class="{ 'cal-text-done': event.done }">{{ event.text }}</span>
                </div>
                <p v-if="event.note" class="cal-event-note">{{ event.note }}</p>
              </div>
              <div class="cal-event-actions">
                <button type="button" class="icon-btn cal-icon-btn" title="编辑" aria-label="编辑日程" @click="startEdit(event)">
                  <AppIcon name="edit" :size="13" />
                </button>
                <button type="button" class="icon-btn cal-icon-btn" title="删除" aria-label="删除日程" @click="removeEvent(event.id)">
                  <AppIcon name="trash" :size="13" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>

    <template v-else>
      <div class="cal-agenda">
        <div class="cal-agenda-toolbar">
          <label class="cal-search">
            <AppIcon name="search" :size="13" />
            <input
              v-model="agendaQuery"
              type="text"
              placeholder="搜索日程、备注或日期…"
              aria-label="搜索日程"
              spellcheck="false"
            />
            <button v-if="agendaQuery" type="button" class="cal-search-clear" aria-label="清空搜索" @click="agendaQuery = ''">
              <AppIcon name="x" :size="11" />
            </button>
          </label>
          <div class="cal-agenda-filters" role="tablist" aria-label="筛选日程">
            <button
              v-for="item in STATUS_FILTERS"
              :key="item.id"
              type="button"
              role="tab"
              class="cal-chip"
              :class="{ active: agendaStatus === item.id }"
              :aria-selected="agendaStatus === item.id"
              @click="agendaStatus = item.id"
            >
              {{ item.label }}
            </button>
          </div>
        </div>

        <div class="cal-agenda-scroll">
          <div v-if="agendaEvents.length === 0" class="cal-empty cal-empty-tall">
            <div class="cal-empty-icon"><AppIcon name="calendar" :size="22" /></div>
            <p class="cal-empty-title">{{ events.length === 0 ? '还没有日程' : '没有匹配的日程' }}</p>
            <p class="cal-empty-hint">
              {{ events.length === 0 ? '切换到「月历」，点击任意日期即可添加日程。' : '试试更换关键词或筛选项。' }}
            </p>
          </div>
          <template v-else>
            <template v-if="agendaGroups.upcoming.length > 0">
              <div class="cal-section-title">即将到来 <span>{{ upcomingCount }}</span></div>
              <div v-for="group in agendaGroups.upcoming" :key="'up-' + group.date" class="cal-agenda-group">
                <button type="button" class="cal-group-head" title="在月历中查看" @click="jumpToDate(group.date)">
                  <span class="cal-group-date">{{ dateHeading(group.date, today) }}</span>
                  <span class="cal-group-count">{{ group.events.length }} 项</span>
                </button>
                <div
                  v-for="event in group.events"
                  :key="event.id"
                  class="cal-agenda-row"
                  :class="{ 'cal-agenda-done': event.done }"
                  @click="jumpToDate(event.date)"
                >
                  <button
                    type="button"
                    class="cal-check"
                    :class="{ done: event.done }"
                    :aria-label="event.done ? '标记为未完成' : '标记为已完成'"
                    @click.stop="onToggle(event.id)"
                  >
                    <AppIcon v-if="event.done" name="check" :size="12" />
                  </button>
                  <span class="cal-dot" :class="'cal-bg-' + event.color"></span>
                  <span class="cal-time-badge" :class="{ 'cal-time-empty': !event.time }">{{ event.time ?? '全天' }}</span>
                  <span class="cal-agenda-text" :class="{ 'cal-text-done': event.done }">{{ event.text }}</span>
                </div>
              </div>
            </template>

            <template v-if="agendaGroups.past.length > 0">
              <div class="cal-section-title">已过去 <span>{{ pastCount }}</span></div>
              <div v-for="group in displayedPast" :key="'past-' + group.date" class="cal-agenda-group">
                <button type="button" class="cal-group-head" title="在月历中查看" @click="jumpToDate(group.date)">
                  <span class="cal-group-date">{{ dateHeading(group.date, today) }}</span>
                  <span class="cal-group-count">{{ group.events.length }} 项</span>
                </button>
                <div
                  v-for="event in group.events"
                  :key="event.id"
                  class="cal-agenda-row"
                  :class="{ 'cal-agenda-done': event.done }"
                  @click="jumpToDate(event.date)"
                >
                  <button
                    type="button"
                    class="cal-check"
                    :class="{ done: event.done }"
                    :aria-label="event.done ? '标记为未完成' : '标记为已完成'"
                    @click.stop="onToggle(event.id)"
                  >
                    <AppIcon v-if="event.done" name="check" :size="12" />
                  </button>
                  <span class="cal-dot" :class="'cal-bg-' + event.color"></span>
                  <span class="cal-time-badge" :class="{ 'cal-time-empty': !event.time }">{{ event.time ?? '全天' }}</span>
                  <span class="cal-agenda-text">{{ event.text }}</span>
                  <span v-if="isEventOverdue(event, today)" class="cal-overdue-badge">逾期</span>
                </div>
              </div>
              <button
                v-if="!agendaQuery.trim() && agendaStatus === 'all' && agendaGroups.past.length > 3"
                type="button"
                class="cal-more-btn"
                @click="showPast = !showPast"
              >
                {{ showPast ? '收起较早日程' : `显示全部 ${agendaGroups.past.length} 个日期` }}
              </button>
            </template>
          </template>
        </div>
      </div>
    </template>

    <div v-if="undoState" class="cal-undo" role="status">
      <span class="cal-undo-text">{{ undoState.message }}</span>
      <button type="button" class="cal-undo-btn" @click="undoLast">
        <AppIcon name="undo" :size="12" />
        <span>撤销</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.cal-panel {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.cal-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px 8px;
  flex-shrink: 0;
}

.cal-tabs {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--panel);
}

.cal-tab {
  height: 24px;
  padding: 0 12px;
  border-radius: 6px;
  font-size: 11.5px;
  color: var(--muted);
  transition: background-color 0.15s, color 0.15s;
}

.cal-tab:hover {
  color: var(--foreground);
}

.cal-tab.active {
  background: var(--background);
  color: var(--primary);
  font-weight: 600;
  box-shadow: 0 1px 2px var(--shadow-color);
}

.cal-total {
  font-size: 11px;
  color: var(--muted);
}

.cal-head {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 12px 8px;
  flex-shrink: 0;
}

.cal-nav-btn {
  width: 26px;
  height: 26px;
  border-radius: 7px;
}

.cal-title-wrap {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  line-height: 1.25;
}

.cal-title {
  margin: 0;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--foreground);
  white-space: nowrap;
}

.cal-month-count {
  font-size: 10px;
  color: var(--muted);
}

.cal-today-btn {
  padding: 0.3rem 0.55rem;
  font-size: 11px;
  border-radius: 7px;
  flex-shrink: 0;
}

.cal-weekdays {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 3px;
  padding: 0 12px;
  flex-shrink: 0;
}

.cal-weekday {
  padding: 2px 0 4px;
  text-align: center;
  font-size: 10.5px;
  color: var(--muted);
}

.cal-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 3px;
  padding: 0 12px 8px;
  flex-shrink: 0;
}

.cal-cell {
  position: relative;
  display: flex;
  min-height: 42px;
  align-items: center;
  justify-content: center;
  padding: 3px 2px 9px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: var(--panel);
  font-size: 12px;
  color: var(--foreground);
  transition: border-color 0.15s, background-color 0.15s, color 0.15s;
}

.cal-cell:hover {
  border-color: var(--primary);
}

.cal-cell:focus-visible {
  outline: none;
  border-color: var(--primary);
  box-shadow: 0 0 0 2px var(--primary-ring);
}

.cal-cell-outside {
  opacity: 0.38;
}

.cal-cell-today {
  color: var(--primary);
  font-weight: 700;
}

.cal-cell-today .cal-day-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  margin-top: -2px;
  border-radius: 999px;
  border: 1.5px solid var(--primary);
}

.cal-cell-selected {
  background: var(--primary-soft);
  border-color: var(--primary);
  color: var(--primary);
  font-weight: 700;
  opacity: 1;
}

.cal-day-num {
  line-height: 1;
}

.cal-dots {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
}

.cal-dot {
  display: inline-block;
  width: 4px;
  height: 4px;
  border-radius: 999px;
  flex-shrink: 0;
}

.cal-dot-done {
  opacity: 0.35;
}

.cal-bg-indigo {
  background: var(--primary);
}

.cal-bg-sky {
  background: #0ea5e9;
}

.cal-bg-emerald {
  background: #10b981;
}

.cal-bg-amber {
  background: #f59e0b;
}

.cal-bg-rose {
  background: #f43f5e;
}

.cal-day-panel {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px 14px;
  border-top: 1px solid var(--border);
}

.cal-day-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.cal-day-title {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--foreground);
}

.cal-day-sub {
  margin-top: 1px;
  font-size: 10.5px;
  color: var(--muted);
}

.cal-overdue {
  color: #e11d48;
}

:global(.dark) .cal-overdue {
  color: #fb7185;
}

.cal-add-form {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.cal-add-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.cal-add-input {
  flex: 1;
  min-width: 0;
  padding: 0.4rem 0.58rem;
  font-size: 12px;
}

.cal-add-btn {
  flex-shrink: 0;
  padding: 0.38rem 0.62rem;
  font-size: 11.5px;
}

.cal-add-options,
.cal-editor-grid {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.cal-opt-field {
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

.cal-opt-field:focus-within {
  border-color: var(--primary);
  box-shadow: 0 0 0 2px var(--primary-ring);
}

.cal-time-input {
  width: 82px;
  border: none;
  background: transparent;
  color: var(--foreground);
  font-size: 11.5px;
  font-family: inherit;
  outline: none;
}

:global(.dark) .cal-time-input {
  color-scheme: dark;
}

.cal-category-select {
  height: 26px;
  padding: 0 5px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--background);
  color: var(--foreground);
  font-size: 11px;
  font-family: inherit;
  outline: none;
}

.cal-category-select:focus {
  border-color: var(--primary);
}

.cal-hint {
  font-size: 10px;
  color: var(--muted);
}

.cal-event-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.cal-empty {
  padding: 12px 6px;
  text-align: center;
  font-size: 11.5px;
  color: var(--muted);
}

.cal-empty-tall {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 38px 18px;
}

.cal-empty-icon {
  display: flex;
  width: 46px;
  height: 46px;
  align-items: center;
  justify-content: center;
  border-radius: 13px;
  border: 1px solid var(--border);
  background: var(--panel);
  color: var(--muted);
  margin-bottom: 4px;
}

.cal-empty-title {
  margin: 0;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--foreground);
}

.cal-empty-hint {
  margin: 0;
  max-width: 220px;
  font-size: 11px;
  line-height: 1.6;
  color: var(--muted);
}

.cal-event-item {
  border-radius: 8px;
  transition: background-color 0.15s;
}

.cal-event-item:hover {
  background: var(--panel);
}

.cal-event-row {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  padding: 6px 4px;
}

.cal-check {
  display: inline-flex;
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  margin-top: 1px;
  border: 1.5px solid var(--border);
  border-radius: 5px;
  color: #fff;
  transition: border-color 0.15s, background-color 0.15s;
}

.cal-check:hover {
  border-color: var(--primary);
}

.cal-check.done {
  border-color: var(--primary);
  background: var(--primary);
}

.cal-event-bar {
  width: 3px;
  align-self: stretch;
  min-height: 18px;
  border-radius: 999px;
  flex-shrink: 0;
  margin-top: 1px;
}

.cal-event-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.cal-event-top {
  display: flex;
  align-items: baseline;
  gap: 5px;
  flex-wrap: wrap;
}

.cal-time-badge {
  flex-shrink: 0;
  padding: 0 4px;
  border-radius: 4px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  line-height: 1.6;
}

.cal-time-empty {
  background: var(--panel);
  color: var(--muted);
}

.cal-event-item:hover .cal-time-empty {
  background: var(--background);
}

.cal-event-text {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--foreground);
  word-break: break-word;
}

.cal-text-done {
  color: var(--muted);
  text-decoration: line-through;
}

.cal-event-note {
  margin: 0;
  font-size: 10.5px;
  line-height: 1.5;
  color: var(--muted);
  word-break: break-word;
}

.cal-event-actions {
  display: flex;
  align-items: center;
  gap: 1px;
  opacity: 0.55;
  transition: opacity 0.15s;
}

.cal-event-item:hover .cal-event-actions,
.cal-event-item:focus-within .cal-event-actions {
  opacity: 1;
}

.cal-icon-btn {
  width: 23px;
  height: 23px;
  border-radius: 6px;
}

.cal-editor {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--panel);
}

.cal-editor-input {
  padding: 0.38rem 0.55rem;
  font-size: 12px;
}

.cal-editor-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}

.cal-btn-sm {
  padding: 0.32rem 0.55rem;
  font-size: 11px;
  border-radius: 7px;
}

.cal-agenda {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.cal-agenda-toolbar {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 0 12px 9px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}

.cal-search {
  display: flex;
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

.cal-search:focus-within {
  border-color: var(--primary);
  box-shadow: 0 0 0 2px var(--primary-ring);
}

.cal-search input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  color: var(--foreground);
  font-size: 11.5px;
  font-family: inherit;
  outline: none;
}

.cal-search-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border-radius: 999px;
  color: var(--muted);
}

.cal-search-clear:hover {
  background: var(--panel);
  color: var(--foreground);
}

.cal-agenda-filters {
  display: flex;
  align-items: center;
  gap: 4px;
}

.cal-chip {
  height: 25px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid var(--border);
  font-size: 11px;
  color: var(--muted);
  transition: background-color 0.15s, color 0.15s, border-color 0.15s;
}

.cal-chip:hover {
  color: var(--foreground);
}

.cal-chip.active {
  background: var(--primary-soft);
  border-color: transparent;
  color: var(--primary);
  font-weight: 600;
}

.cal-agenda-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 10px 12px 18px;
}

.cal-section-title {
  display: flex;
  align-items: center;
  gap: 5px;
  margin: 2px 0 6px;
  font-size: 11px;
  font-weight: 700;
  color: var(--muted);
  letter-spacing: 0.02em;
}

.cal-section-title span {
  padding: 0 5px;
  border-radius: 999px;
  background: var(--panel);
  font-size: 10px;
  font-weight: 500;
}

.cal-section-title + .cal-section-title,
.cal-agenda-group + .cal-section-title {
  margin-top: 14px;
}

.cal-agenda-group {
  margin-bottom: 8px;
  border: 1px solid var(--border);
  border-radius: 9px;
  overflow: hidden;
  background: var(--background);
}

.cal-group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 7px 9px;
  background: var(--panel);
  color: var(--foreground);
  text-align: left;
  font-size: 11.5px;
  font-weight: 600;
}

.cal-group-head:hover .cal-group-date {
  color: var(--primary);
}

.cal-group-count {
  flex-shrink: 0;
  font-size: 10px;
  font-weight: 400;
  color: var(--muted);
}

.cal-agenda-row {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 7px 9px;
  border-top: 1px solid var(--border);
  cursor: pointer;
  transition: background-color 0.15s;
}

.cal-agenda-row:hover {
  background: var(--panel);
}

.cal-agenda-text {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--foreground);
  word-break: break-word;
}

.cal-agenda-done .cal-agenda-text {
  color: var(--muted);
  text-decoration: line-through;
}

.cal-overdue-badge {
  flex-shrink: 0;
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(244, 63, 94, 0.14);
  color: #e11d48;
  font-size: 10px;
}

:global(.dark) .cal-overdue-badge {
  color: #fb7185;
}

.cal-more-btn {
  display: block;
  width: 100%;
  padding: 6px;
  border-radius: 7px;
  border: 1px dashed var(--border);
  color: var(--muted);
  font-size: 11px;
}

.cal-more-btn:hover {
  color: var(--foreground);
  border-color: var(--muted);
}

.cal-undo {
  position: absolute;
  left: 10px;
  right: 10px;
  bottom: 10px;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 10px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 11.5px;
  box-shadow: 0 8px 22px var(--shadow-color);
}

.cal-undo-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cal-undo-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex-shrink: 0;
  padding: 2px 6px;
  border-radius: 5px;
  font-weight: 600;
  color: var(--primary);
}

.cal-undo-btn:hover {
  background: var(--background);
}
</style>
