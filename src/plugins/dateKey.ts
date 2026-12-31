export function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

export function formatDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

export function parseDateKey(key: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null
  return date
}

export function isDateKey(value: unknown): value is string {
  return typeof value === 'string' && parseDateKey(value) !== null
}

export function todayKey(now = new Date()): string {
  return formatDateKey(now)
}

export function addDaysKey(key: string, delta: number): string {
  const date = parseDateKey(key)
  if (!date) return key
  date.setDate(date.getDate() + delta)
  return formatDateKey(date)
}

export function diffDays(fromKey: string, toKey: string): number {
  const from = parseDateKey(fromKey)
  const to = parseDateKey(toKey)
  if (!from || !to) return 0
  const fromUtc = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())
  const toUtc = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate())
  return Math.round((toUtc - fromUtc) / 86_400_000)
}

export function addMonthsKey(key: string, delta: number): string {
  const date = parseDateKey(key)
  if (!date) return key
  const day = date.getDate()
  const target = new Date(date.getFullYear(), date.getMonth() + delta, 1)
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
  target.setDate(Math.min(day, lastDay))
  return formatDateKey(target)
}

export function weekdayIndex(key: string): number {
  return parseDateKey(key)?.getDay() ?? 0
}
