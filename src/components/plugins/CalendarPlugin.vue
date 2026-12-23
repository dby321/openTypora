<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AppIcon from '../AppIcon.vue'

interface CalendarEvent {
  id: string
  text: string
}

const STORAGE_KEY = 'opentypora-plugin-calendar-v1'

function pad(value: number): string {
  return String(value).padStart(2, '0')
}
function dateKey(year: number, month: number, day: number): string {
  return `${year}-${pad(month + 1)}-${pad(day)}`
}
function loadEvents(): Record<string, CalendarEvent[]> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    if (!parsed || typeof parsed !== 'object') return {}
    const result: Record<string, CalendarEvent[]> = {}
    for (const [key, list] of Object.entries(parsed as Record<string, unknown>)) {
      if (!Array.isArray(list)) continue
      result[key] = list
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => ({ id: String(item.id ?? crypto.randomUUID()), text: String(item.text ?? '') }))
        .filter((item) => item.text.trim() !== '')
    }
    return result
  } catch {
    return {}
  }
}

const now = new Date()
const todayKey = dateKey(now.getFullYear(), now.getMonth(), now.getDate())
const viewYear = ref(now.getFullYear())
const viewMonth = ref(now.getMonth())
const selectedDate = ref(todayKey)
const events = ref<Record<string, CalendarEvent[]>>(loadEvents())
const draft = ref('')

watch(
  events,
  (value) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
    } catch {
      // ignore persistence failure
    }
  },
  { deep: true },
)

const weekDays = ['日', '一', '二', '三', '四', '五', '六']
const monthTitle = computed(() => `${viewYear.value} 年 ${viewMonth.value + 1} 月`)

interface CalendarCell {
  key: string
  day: number
  inMonth: boolean
  isToday: boolean
}

const days = computed<CalendarCell[]>(() => {
  const year = viewYear.value
  const month = viewMonth.value
  const firstWeekday = new Date(year, month, 1).getDay()
  const cells: CalendarCell[] = []
  for (let i = 0; i < 42; i++) {
    const date = new Date(year, month, 1 - firstWeekday + i)
    const y = date.getFullYear()
    const m = date.getMonth()
    const d = date.getDate()
    const key = dateKey(y, m, d)
    cells.push({
      key,
      day: d,
      inMonth: m === month,
      isToday: key === todayKey,
    })
  }
  return cells
})

const selectedEvents = computed(() => events.value[selectedDate.value] ?? [])

function changeMonth(delta: number) {
  const date = new Date(viewYear.value, viewMonth.value + delta, 1)
  viewYear.value = date.getFullYear()
  viewMonth.value = date.getMonth()
}

function goToday() {
  const date = new Date()
  viewYear.value = date.getFullYear()
  viewMonth.value = date.getMonth()
  selectedDate.value = dateKey(date.getFullYear(), date.getMonth(), date.getDate())
}

function selectDay(cell: CalendarCell) {
  selectedDate.value = cell.key
  if (!cell.inMonth) {
    const [year, month] = cell.key.split('-').map(Number)
    viewYear.value = year
    viewMonth.value = month - 1
  }
}

function addEvent() {
  const text = draft.value.trim()
  if (!text) return
  const list = events.value[selectedDate.value] ?? []
  events.value[selectedDate.value] = [
    ...list,
    { id: crypto.randomUUID(), text },
  ]
  draft.value = ''
}

function removeEvent(id: string) {
  const list = events.value[selectedDate.value] ?? []
  const next = list.filter((item) => item.id !== id)
  if (next.length > 0) events.value[selectedDate.value] = next
  else delete events.value[selectedDate.value]
}
</script>

<template>
  <div class="calendar-panel">
    <div class="calendar-head">
      <div class="flex items-center gap-2">
        <button type="button" class="icon-btn" title="上个月" @click="changeMonth(-1)">
          <AppIcon name="chevron-left" :size="16" />
        </button>
        <h3 class="calendar-title">{{ monthTitle }}</h3>
        <button type="button" class="icon-btn" title="下个月" @click="changeMonth(1)">
          <AppIcon name="chevron-right" :size="16" />
        </button>
      </div>
      <button type="button" class="btn-base" @click="goToday">回到今天</button>
    </div>
    <div class="calendar-grid calendar-weekdays">
      <div v-for="day in weekDays" :key="day" class="calendar-weekday">{{ day }}</div>
    </div>
    <div class="calendar-grid calendar-days">
      <button
        v-for="cell in days"
        :key="cell.key"
        type="button"
        class="calendar-cell"
        :class="{
          'calendar-cell-outside': !cell.inMonth,
          'calendar-cell-today': cell.isToday,
          'calendar-cell-selected': selectedDate === cell.key,
        }"
        @click="selectDay(cell)"
      >
        <span>{{ cell.day }}</span>
        <span v-if="(events[cell.key]?.length ?? 0) > 0" class="calendar-dot"></span>
      </button>
    </div>
    <div class="calendar-events">
      <div class="calendar-events-head">
        <span class="text-xs font-semibold text-foreground">{{ selectedDate }} 的日程</span>
        <span class="text-[11px] text-muted">{{ selectedEvents.length }} 条</span>
      </div>
      <div class="calendar-add-row">
        <input
          v-model="draft"
          type="text"
          class="input-base flex-1"
          placeholder="添加当天的日程或备注，按 Enter 保存…"
          @keydown.enter.prevent="addEvent"
        />
        <button type="button" class="btn-base btn-primary shrink-0" @click="addEvent">添加</button>
      </div>
      <div class="calendar-event-list">
        <div v-if="selectedEvents.length === 0" class="calendar-empty">这一天还没有日程</div>
        <div v-for="event in selectedEvents" :key="event.id" class="calendar-event-row">
          <span class="calendar-event-dot"></span>
          <span class="flex-1 min-w-0 text-xs break-words">{{ event.text }}</span>
          <button type="button" class="icon-btn icon-btn-sm" title="删除" @click="removeEvent(event.id)">
            <AppIcon name="trash" :size="13" />
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.calendar-panel { display: flex; flex-direction: column; gap: 10px; padding: 14px 16px; overflow-y: auto; max-height: 62vh; }
.calendar-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.calendar-title { min-width: 120px; text-align: center; font-size: 14px; font-weight: 700; }
.calendar-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; }
.calendar-weekday { padding: 4px 0; text-align: center; font-size: 11px; color: var(--muted); }
.calendar-cell { position: relative; display: flex; min-height: 46px; align-items: center; justify-content: center; border-radius: 8px; border: 1px solid transparent; background: var(--panel); font-size: 12.5px; color: var(--foreground); transition: border-color .15s, background-color .15s; }
.calendar-cell:hover { border-color: var(--primary); }
.calendar-cell-outside { opacity: .38; }
.calendar-cell-today { color: var(--primary); font-weight: 700; }
.calendar-cell-selected { background: var(--primary-soft); border-color: var(--primary); color: var(--primary); font-weight: 700; }
.calendar-dot { position: absolute; bottom: 5px; width: 4px; height: 4px; border-radius: 999px; background: var(--primary); }
.calendar-events { margin-top: 4px; padding-top: 10px; border-top: 1px solid var(--border); display: flex; flex-direction: column; gap: 8px; }
.calendar-events-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.calendar-add-row { display: flex; gap: 8px; }
.calendar-event-list { display: flex; flex-direction: column; gap: 4px; }
.calendar-empty { padding: 10px 0; font-size: 12px; color: var(--muted); text-align: center; }
.calendar-event-row { display: flex; align-items: center; gap: 7px; padding: 6px 8px; border-radius: 8px; background: var(--panel); }
.calendar-event-dot { width: 6px; height: 6px; flex-shrink: 0; border-radius: 999px; background: var(--primary); }
</style>
