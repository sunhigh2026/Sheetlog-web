import type { DiaryEntry, TodoItem } from '../types/sheetlog'

const WEEKDAYS_JA = ['日', '月', '火', '水', '木', '金', '土'] as const

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function formatDateLocal(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

export function formatTimeLocal(d: Date): string {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

export function getNowDateTime(): {
  date: string
  time: string
  createdAt: string
  year: number
} {
  const now = new Date()
  const date = formatDateLocal(now)
  const time = formatTimeLocal(now)
  return {
    date,
    time,
    createdAt: `${date} ${time}`,
    year: now.getFullYear(),
  }
}

export function getTodayDateString(): string {
  return formatDateLocal(new Date())
}

export function addDays(dateStr: string, offsetDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  if (!y || !m || !d) return getTodayDateString()
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() + offsetDays)
  return formatDateLocal(dt)
}

export function getJapaneseWeekday(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  if (!y || !m || !d) return WEEKDAYS_JA[new Date().getDay()]
  const dt = new Date(y, m - 1, d)
  return WEEKDAYS_JA[dt.getDay()] ?? ''
}

export function getYearFromDateString(dateStr: string): number {
  const year = Number(dateStr.slice(0, 4))
  return Number.isFinite(year) && year >= 1970 && year <= 2999 ? year : new Date().getFullYear()
}

export function formatDisplayDate(dateStr: string, includeYear = false): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  if (!y || !m || !d) return dateStr
  const wd = getJapaneseWeekday(dateStr)
  return includeYear ? `${y}年${m}月${d}日 (${wd})` : `${m}月${d}日 (${wd})`
}

export function formatDueDateLabel(dueDate: string, today = getTodayDateString()): {
  label: string
  isOverdue: boolean
  isToday: boolean
} {
  if (!dueDate || dueDate === 'なし') {
    return { label: '期限なし', isOverdue: false, isToday: false }
  }
  if (dueDate < today) {
    return { label: `期限切れ ${formatShortDate(dueDate)}`, isOverdue: true, isToday: false }
  }
  if (dueDate === today) {
    return { label: '今日まで', isOverdue: false, isToday: true }
  }
  if (dueDate === addDays(today, 1)) {
    return { label: '明日まで', isOverdue: false, isToday: false }
  }
  return { label: formatShortDate(dueDate), isOverdue: false, isToday: false }
}

export function formatShortDate(dateStr: string): string {
  const parts = dateStr.split('-')
  if (parts.length !== 3) return dateStr
  const m = Number(parts[1])
  const d = Number(parts[2])
  return `${m}/${d}`
}

export function formatSlashDate(dateStr: string): string {
  const parts = dateStr.split('-')
  if (parts.length !== 3) return dateStr
  return `${parts[0]}/${parts[1]}/${parts[2]}`
}

export interface CalendarCell {
  date: string
  day: number
  inMonth: boolean
}

export function getCalendarGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstOfMonth = new Date(year, monthIndex, 1)
  const startOffset = firstOfMonth.getDay() // 0 (Sun) - 6 (Sat)
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()
  const totalCells = startOffset + daysInMonth > 35 ? 42 : 35

  const cells: CalendarCell[] = []
  const cursor = new Date(year, monthIndex, 1 - startOffset)
  for (let i = 0; i < totalCells; i += 1) {
    cells.push({
      date: formatDateLocal(cursor),
      day: cursor.getDate(),
      inMonth: cursor.getMonth() === monthIndex && cursor.getFullYear() === year,
    })
    cursor.setDate(cursor.getDate() + 1)
  }
  return cells
}

export function calculateStreakDays(entries: DiaryEntry[]): number {
  const activeDates = new Set<string>()
  for (const entry of entries) {
    if (entry.syncState === 'pending_delete') continue
    if (/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) {
      activeDates.add(entry.date)
    }
  }
  if (activeDates.size === 0) return 0

  const today = getTodayDateString()
  let cursor = activeDates.has(today) ? today : addDays(today, -1)
  if (!activeDates.has(cursor)) return 0

  let streak = 0
  while (activeDates.has(cursor)) {
    streak += 1
    cursor = addDays(cursor, -1)
  }
  return streak
}

export function selectTodayTodos(todos: TodoItem[], today = getTodayDateString()): TodoItem[] {
  const eligible = todos.filter((todo) => {
    if (todo.syncState === 'pending_delete') return false
    if (todo.status === '完了') return false

    const hasDue = Boolean(todo.dueDate && todo.dueDate !== 'なし')
    const isDueTodayOrOverdue = hasDue && todo.dueDate <= today
    const isMust = todo.priority === 'Must'
    const isCreatedToday = todo.createdAt.startsWith(today)

    return isDueTodayOrOverdue || isMust || isCreatedToday
  })

  return eligible
    .sort((a, b) => {
      const aOverdue = a.dueDate !== 'なし' && a.dueDate < today ? 1 : 0
      const bOverdue = b.dueDate !== 'なし' && b.dueDate < today ? 1 : 0
      if (aOverdue !== bOverdue) return bOverdue - aOverdue

      const aMust = a.priority === 'Must' ? 1 : 0
      const bMust = b.priority === 'Must' ? 1 : 0
      if (aMust !== bMust) return bMust - aMust

      const aDueToday = a.dueDate === today ? 1 : 0
      const bDueToday = b.dueDate === today ? 1 : 0
      if (aDueToday !== bDueToday) return bDueToday - aDueToday

      return b.createdAt.localeCompare(a.createdAt)
    })
    .slice(0, 5)
}

export function sortDiaryEntriesDesc(entries: DiaryEntry[]): DiaryEntry[] {
  return [...entries].sort((a, b) => {
    const dateCmp = b.date.localeCompare(a.date)
    if (dateCmp !== 0) return dateCmp
    const timeCmp = b.time.localeCompare(a.time)
    if (timeCmp !== 0) return timeCmp
    return (b.rowNumber ?? 0) - (a.rowNumber ?? 0)
  })
}

export function generateLocalId(prefix: 'diary' | 'todo'): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}_${crypto.randomUUID()}`
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}
