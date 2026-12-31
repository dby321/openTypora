import test from 'node:test'
import assert from 'node:assert/strict'
import { addMonthsKey } from '../src/plugins/dateKey.ts'
import {
  addCalendarEvent,
  buildMonthGrid,
  dateHeading,
  eventsForDate,
  filterCalendarEvents,
  parseCalendarStorage,
  removeCalendarEvent,
  serializeCalendarStorage,
  shiftMonth,
  splitAgendaGroups,
  toggleCalendarEvent,
  updateCalendarEvent,
  type CalendarEvent,
} from '../src/plugins/calendar.ts'

const TODAY = '2026-12-31'

function event(overrides: Partial<CalendarEvent> & { id: string; date: string; text: string }): CalendarEvent {
  const now = overrides.createdAt ?? 100
  return {
    id: overrides.id,
    date: overrides.date,
    text: overrides.text,
    time: overrides.time ?? null,
    note: overrides.note ?? '',
    color: overrides.color ?? 'indigo',
    done: overrides.done ?? false,
    createdAt: now,
    updatedAt: overrides.updatedAt ?? now,
    completedAt: overrides.completedAt ?? null,
  }
}

test('buildMonthGrid returns 42 cells with outside-month flags and today marker', () => {
  const grid = buildMonthGrid(2026, 11, TODAY)
  assert.equal(grid.length, 42)
  assert.equal(grid[0].weekday, 0)
  assert.equal(grid[0].inMonth, false)
  assert.equal(grid.find((cell) => cell.key === TODAY)?.isToday, true)
  assert.equal(grid.find((cell) => cell.key === TODAY)?.inMonth, true)
  assert.equal(grid.filter((cell) => cell.inMonth).length, 31)
})

test('shiftMonth rolls over years and addMonthsKey clamps month-end dates', () => {
  assert.deepEqual(shiftMonth(2026, 11, 1), { year: 2027, month: 0 })
  assert.deepEqual(shiftMonth(2026, 0, -1), { year: 2025, month: 11 })
  assert.equal(addMonthsKey('2026-01-31', 1), '2026-02-28')
  assert.equal(addMonthsKey('2024-01-31', 1), '2024-02-29')
})

test('parseCalendarStorage migrates legacy date-map format', () => {
  const legacy = JSON.stringify({
    '2026-12-31': [{ id: 'a', text: '跨年' }],
    '2027-01-01': [{ id: 'b', text: '   ' }, { text: '元旦' }],
    bad: [{ id: 'c', text: '忽略' }],
  })
  const events = parseCalendarStorage(legacy, 77)
  assert.equal(events.length, 2)
  assert.equal(events[0].date, '2026-12-31')
  assert.equal(events[0].color, 'indigo')
  assert.equal(events[1].date, '2027-01-01')
  assert.equal(events[1].text, '元旦')

  const v2 = parseCalendarStorage(serializeCalendarStorage(events))
  assert.equal(v2.length, 2)
  assert.deepEqual(v2.map((item) => item.date), ['2026-12-31', '2027-01-01'])
  assert.deepEqual(parseCalendarStorage('{oops'), [])
})

test('CRUD operations validate dates/times and preserve immutability', () => {
  const base: CalendarEvent[] = []
  const added = addCalendarEvent(
    base,
    { date: TODAY, text: '  晚饭 \n 聚会 ', time: '25:99', color: 'rose' },
    1000,
  )
  assert.equal(base.length, 0)
  assert.equal(added[0].text, '晚饭 聚会')
  assert.equal(added[0].time, null)
  assert.equal(added[0].color, 'rose')
  assert.equal(addCalendarEvent(added, { date: 'bad', text: 'x' }).length, 1)
  const updated = updateCalendarEvent(added, added[0].id, { time: '18:30', note: ' 带礼物 ' }, 2000)
  assert.equal(updated[0].time, '18:30')
  assert.equal(updated[0].note, '带礼物')
  const toggled = toggleCalendarEvent(updated, updated[0].id, 3000)
  assert.equal(toggled[0].done, true)
  assert.equal(toggled[0].completedAt, 3000)
  assert.equal(removeCalendarEvent(toggled, toggled[0].id).length, 0)
})

test('eventsForDate sorts all-day items before timed items', () => {
  const list = [
    event({ id: 'late', date: TODAY, text: '晚上', time: '20:00', createdAt: 1 }),
    event({ id: 'allday', date: TODAY, text: '全天', time: null, createdAt: 5 }),
    event({ id: 'morning', date: TODAY, text: '早上', time: '08:00', createdAt: 9 }),
    event({ id: 'other', date: '2027-01-01', text: '别的日子' }),
  ]
  assert.deepEqual(eventsForDate(list, TODAY).map((item) => item.id), ['allday', 'morning', 'late'])
})

test('agenda groups upcoming ascending and past descending', () => {
  const list = [
    event({ id: 'old1', date: '2026-12-20', text: '旧一' }),
    event({ id: 'old2', date: '2026-12-29', text: '旧二' }),
    event({ id: 'today', date: TODAY, text: '今天' }),
    event({ id: 'future', date: '2027-01-03', text: '未来' }),
  ]
  const { upcoming, past } = splitAgendaGroups(list, TODAY)
  assert.deepEqual(upcoming.map((g) => g.date), [TODAY, '2027-01-03'])
  assert.deepEqual(past.map((g) => g.date), ['2026-12-29', '2026-12-20'])
})

test('filterCalendarEvents supports query, status and chronological order', () => {
  const list = [
    event({ id: '2', date: '2027-01-02', text: '项目评审', note: '带方案', time: '09:00' }),
    event({ id: '1', date: '2026-12-31', text: '项目复盘', done: true }),
    event({ id: '3', date: '2027-01-01', text: '买花' }),
  ]
  const hits = filterCalendarEvents(list, { query: '项目', status: 'all' })
  assert.deepEqual(hits.map((item) => item.id), ['1', '2'])
  assert.deepEqual(
    filterCalendarEvents(list, { query: '方案', status: 'active' }).map((item) => item.id),
    ['2'],
  )
  assert.deepEqual(
    filterCalendarEvents(list, { status: 'done' }).map((item) => item.id),
    ['1'],
  )
})

test('dateHeading renders relative and cross-year Chinese labels', () => {
  assert.equal(dateHeading(TODAY, TODAY), '今天 · 12月31日 周四')
  assert.equal(dateHeading('2027-01-01', TODAY), '明天 · 2027年1月1日 周五')
  assert.equal(dateHeading('2026-12-30', TODAY), '昨天 · 12月30日 周三')
  assert.equal(dateHeading('2026-12-25', TODAY), '12月25日 周五')
})
