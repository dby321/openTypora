import { isDateKey, pad2, parseDateKey, todayKey } from './dateKey'
import { cleanSingleLine, createId } from './todo'

export type CalendarColor = 'indigo' | 'sky' | 'emerald' | 'amber' | 'rose'
export type CalendarStatusFilter = 'all' | 'active' | 'done'

export interface CalendarEvent {
  id: string
  date: string
  text: string
  time: string | null
  note: string
  color: CalendarColor
  done: boolean
  createdAt: number
  updatedAt: number
  completedAt: number | null
}

export interface CalendarEventDraft {
  date: string
  text: string
  time?: string | null
  note?: string
  color?: CalendarColor
}

export interface CalendarEventPatch {
  date?: string
  text?: string
  time?: string | null
  note?: string
  color?: CalendarColor
}

export interface CalendarCell {
  key: string
  day: number
  inMonth: boolean
  isToday: boolean
  weekday: number
}

export interface CalendarGroup {
  date: string
  events: CalendarEvent[]
}

export const CALENDAR_STORAGE_KEY = 'opentypora-plugin-calendar-v1'
export const CALENDAR_COLORS: CalendarColor[] = ['indigo', 'sky', 'emerald', 'amber', 'rose']
export const CALENDAR_COLOR_LABELS: Record<CalendarColor, string> = {
  indigo: '默认',
  sky: '工作',
  emerald: '生活',
  amber: '提醒',
  rose: '重要',
}
export const CALENDAR_WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']

export function normalizeCalendarColor(value: unknown): CalendarColor {
  return value === 'sky' || value === 'emerald' || value === 'amber' || value === 'rose' || value === 'indigo'
    ? value
    : 'indigo'
}

export function isValidTime(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
}

export function normalizeTime(value: unknown): string | null {
  return isValidTime(value) ? value : null
}

export function normalizeCalendarEvent(raw: unknown, fallbackDate?: string, now = Date.now()): CalendarEvent | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Record<string, unknown>
  const date = isDateKey(item.date) ? item.date : isDateKey(fallbackDate) ? fallbackDate : null
  if (!date) return null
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
  return {
    id: typeof item.id === 'string' && item.id.trim() ? item.id : createId(),
    date,
    text,
    time: normalizeTime(item.time),
    note: typeof item.note === 'string' ? item.note.trim() : '',
    color: normalizeCalendarColor(item.color),
    done,
    createdAt,
    updatedAt,
    completedAt,
  }
}

export function parseCalendarStorage(raw: string | null, now = Date.now()): CalendarEvent[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    const entries: Array<{ raw: unknown; date?: string }> = []
    if (Array.isArray(parsed)) {
      for (const item of parsed) entries.push({ raw: item })
    } else if (parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).events)) {
      for (const item of (parsed as { events: unknown[] }).events) entries.push({ raw: item })
    } else if (parsed && typeof parsed === 'object') {
      for (const [date, list] of Object.entries(parsed as Record<string, unknown>)) {
        if (!isDateKey(date) || !Array.isArray(list)) continue
        for (const item of list) entries.push({ raw: item, date })
      }
    }
    const seen = new Set<string>()
    const result: CalendarEvent[] = []
    for (const entry of entries) {
      const event = normalizeCalendarEvent(entry.raw, entry.date, now)
      if (!event) continue
      if (seen.has(event.id)) event.id = createId()
      seen.add(event.id)
      result.push(event)
    }
    return result
  } catch {
    return []
  }
}

export function serializeCalendarStorage(events: CalendarEvent[]): string {
  return JSON.stringify({ version: 2, events })
}

export function addCalendarEvent(events: CalendarEvent[], draft: CalendarEventDraft, now = Date.now()): CalendarEvent[] {
  const text = cleanSingleLine(draft.text)
  if (!isDateKey(draft.date) || !text) return events
  return [
    ...events,
    {
      id: createId(),
      date: draft.date,
      text,
      time: normalizeTime(draft.time),
      note: typeof draft.note === 'string' ? draft.note.trim() : '',
      color: normalizeCalendarColor(draft.color),
      done: false,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
    },
  ]
}

export function updateCalendarEvent(
  events: CalendarEvent[],
  id: string,
  patch: CalendarEventPatch,
  now = Date.now(),
): CalendarEvent[] {
  return events.map((event) => {
    if (event.id !== id) return event
    const nextDate = patch.date !== undefined && isDateKey(patch.date) ? patch.date : event.date
    const nextText = patch.text !== undefined ? cleanSingleLine(patch.text) : event.text
    return {
      ...event,
      date: nextDate,
      text: nextText || event.text,
      time: patch.time !== undefined ? normalizeTime(patch.time) : event.time,
      note: patch.note !== undefined ? patch.note.trim() : event.note,
      color: patch.color !== undefined ? normalizeCalendarColor(patch.color) : event.color,
      updatedAt: now,
    }
  })
}

export function toggleCalendarEvent(events: CalendarEvent[], id: string, now = Date.now()): CalendarEvent[] {
  return events.map((event) => {
    if (event.id !== id) return event
    const done = !event.done
    return { ...event, done, completedAt: done ? now : null, updatedAt: now }
  })
}

export function removeCalendarEvent(events: CalendarEvent[], id: string): CalendarEvent[] {
  return events.filter((event) => event.id !== id)
}

export function buildMonthGrid(year: number, month: number, today: string): CalendarCell[] {
  const firstWeekday = new Date(year, month, 1).getDay()
  const cells: CalendarCell[] = []
  for (let i = 0; i < 42; i++) {
    const date = new Date(year, month, 1 - firstWeekday + i)
    const key = `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
    cells.push({
      key,
      day: date.getDate(),
      inMonth: date.getMonth() === month,
      isToday: key === today,
      weekday: date.getDay(),
    })
  }
  return cells
}

export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const date = new Date(year, month + delta, 1)
  return { year: date.getFullYear(), month: date.getMonth() }
}

export function monthTitle(year: number, month: number): string {
  return `${year} 年 ${month + 1} 月`
}

export function weekdayName(key: string): string {
  const date = parseDateKey(key)
  if (!date) return ''
  return `周${CALENDAR_WEEKDAYS[date.getDay()]}`
}

export function dateHeading(key: string, today: string): string {
  const date = parseDateKey(key)
  if (!date) return key
  const todayDate = parseDateKey(today)
  const base = todayDate && date.getFullYear() === todayDate.getFullYear()
    ? `${date.getMonth() + 1}月${date.getDate()}日 ${weekdayName(key)}`
    : `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${weekdayName(key)}`
  if (key === today) return `今天 · ${base}`
  if (key === addDay(today, 1)) return `明天 · ${base}`
  if (key === addDay(today, -1)) return `昨天 · ${base}`
  return base
}

function addDay(key: string, delta: number): string {
  const date = parseDateKey(key)
  if (!date) return key
  date.setDate(date.getDate() + delta)
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

export function compareEventsForDay(a: CalendarEvent, b: CalendarEvent): number {
  const timeA = a.time ?? ''
  const timeB = b.time ?? ''
  if (timeA !== timeB) return timeA.localeCompare(timeB)
  return a.createdAt - b.createdAt
}

export function compareEventsChronological(a: CalendarEvent, b: CalendarEvent): number {
  if (a.date !== b.date) return a.date.localeCompare(b.date)
  return compareEventsForDay(a, b)
}

export function eventsForDate(events: CalendarEvent[], date: string): CalendarEvent[] {
  return events.filter((event) => event.date === date).sort(compareEventsForDay)
}

export function groupEventsByDate(events: CalendarEvent[]): CalendarGroup[] {
  const map = new Map<string, CalendarEvent[]>()
  for (const event of events) {
    const list = map.get(event.date)
    if (list) list.push(event)
    else map.set(event.date, [event])
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, list]) => ({ date, events: list.sort(compareEventsForDay) }))
}

export function filterCalendarEvents(
  events: CalendarEvent[],
  options: { query?: string; status: CalendarStatusFilter },
): CalendarEvent[] {
  const query = (options.query ?? '').trim().toLowerCase()
  return events
    .filter((event) => {
      if (options.status === 'active' && event.done) return false
      if (options.status === 'done' && !event.done) return false
      if (!query) return true
      return (
        event.text.toLowerCase().includes(query) ||
        event.note.toLowerCase().includes(query) ||
        event.date.includes(query)
      )
    })
    .sort(compareEventsChronological)
}

export function splitAgendaGroups(
  events: CalendarEvent[],
  today: string,
): { upcoming: CalendarGroup[]; past: CalendarGroup[] } {
  const groups = groupEventsByDate(events)
  const upcoming: CalendarGroup[] = []
  const past: CalendarGroup[] = []
  for (const group of groups) {
    if (group.date >= today) upcoming.push(group)
    else past.push(group)
  }
  past.reverse()
  return { upcoming, past }
}

export function isEventOverdue(event: CalendarEvent, today: string): boolean {
  return !event.done && event.date < today
}

export function calendarToday(now = new Date()): string {
  return todayKey(now)
}
