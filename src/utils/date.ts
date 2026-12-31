import {
  getMoodLabel,
  priorityToJa,
  type DiaryEntry,
  type TodoItem,
  type TodoPriority,
  type TodoSortKey,
} from '../types/sheetlog'

const WEEKDAYS_JA = ['日', '月', '火', '水', '木', '金', '土'] as const

export function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function parseDateParts(dateStr: string): { year: number; month: number; day: number } {
  const [y, m, d] = dateStr.split('-').map(Number)
  if (y >= 1970 && y <= 2999 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
    return { year: y, month: m, day: d }
  }
  const now = new Date()
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() }
}

export const DIAL_MONTH_OPTIONS: Array<{ value: number; label: string }> = Array.from(
  { length: 12 },
  (_, i) => ({
    value: i + 1,
    label: `${i + 1}`,
  }),
)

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
  iso: string
} {
  const now = new Date()
  const date = formatDateLocal(now)
  const time = formatTimeLocal(now)
  return {
    date,
    time,
    createdAt: `${date} ${time}`,
    year: now.getFullYear(),
    iso: now.toISOString(),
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

/**
 * Compute the next occurrence date (`YYYY-MM-DD`) for a repeating ToDo.
 * Handles month-end clamping (e.g. Jan 31 -> Feb 28/29) and year boundaries (Dec 31 -> Jan 1/31).
 */
export function getNextRepeatDate(
  baseDate: string,
  repeat: 'daily' | 'weekly' | 'monthly',
): string {
  const { year, month, day } = parseDateParts(baseDate)
  const normalizedBase = `${year}-${pad2(month)}-${pad2(day)}`
  if (repeat === 'daily') {
    return addDays(normalizedBase, 1)
  }
  if (repeat === 'weekly') {
    return addDays(normalizedBase, 7)
  }
  // monthly: advance 1 calendar month, clamping day to the target month's last day
  const targetYear = month === 12 ? year + 1 : year
  const targetMonthIndex = month === 12 ? 0 : month // 0-based
  const maxDay = getDaysInMonth(targetYear, targetMonthIndex)
  const clampedDay = Math.min(day, maxDay)
  return `${targetYear}-${pad2(targetMonthIndex + 1)}-${pad2(clampedDay)}`
}

/**
 * Format a completion timestamp (`YYYY-MM-DD HH:mm` or `YYYY-MM-DD`) compactly for display.
 * Shows year only when it differs from `today`'s year.
 */
export function formatCompletedAtShort(
  completedAt: string | null | undefined,
  today = getTodayDateString(),
): string | null {
  if (!completedAt) return null
  const trimmed = completedAt.trim()
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}:\d{2}))?/)
  if (!match) return null
  const year = match[1]
  const month = Number(match[2])
  const day = Number(match[3])
  const time = match[4] ? match[4].padStart(5, '0') : ''
  const currentYear = today.slice(0, 4)
  const datePart = year !== currentYear ? `${year}/${month}/${day}` : `${month}/${day}`
  return time ? `${datePart} ${time}` : datePart
}

/**
 * Same day-of-month in the previous month (`YYYY-MM-DD`).
 * Returns `null` when that calendar date does not exist (e.g. Mar 31 -> Feb, Dec 31 -> Nov).
 * Safely rolls back across January -> December of the previous year.
 */
export function getPreviousMonthSameDate(dateStr: string): string | null {
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (year < 1970 || month < 1 || month > 12 || day < 1 || day > 31) return null

  const prevYear = month === 1 ? year - 1 : year
  const prevMonth = month === 1 ? 12 : month - 1
  if (prevYear < 1970) return null
  const maxDay = getDaysInMonth(prevYear, prevMonth - 1)
  if (day > maxDay) return null
  return `${prevYear}-${pad2(prevMonth)}-${pad2(day)}`
}

/**
 * Same month and day in the previous year (`YYYY-MM-DD`).
 * Returns `null` when that calendar date does not exist (e.g. leap day Feb 29 -> non-leap year).
 */
export function getPreviousYearSameDate(dateStr: string): string | null {
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const prevYear = year - 1
  if (prevYear < 1970 || month < 1 || month > 12 || day < 1 || day > 31) return null

  const maxDay = getDaysInMonth(prevYear, month - 1)
  if (day > maxDay) return null
  return `${prevYear}-${pad2(month)}-${pad2(day)}`
}

/**
 * Upcoming Sunday (returns today if today is Sunday).
 */
export function getWeekendDateString(today = getTodayDateString()): string {
  const [y, m, d] = today.split('-').map(Number)
  if (!y || !m || !d) return today
  const dt = new Date(y, m - 1, d)
  const dow = dt.getDay() // 0 Sun .. 6 Sat
  if (dow === 0) return today
  return addDays(today, 7 - dow)
}

/**
 * Monday start of the current week (YYYY-MM-DD).
 */
export function getStartOfWeekDate(today = getTodayDateString()): string {
  const [y, m, d] = today.split('-').map(Number)
  if (!y || !m || !d) return today
  const dt = new Date(y, m - 1, d)
  const dow = dt.getDay()
  const diffToMon = dow === 0 ? -6 : 1 - dow
  return addDays(today, diffToMon)
}

export function getDaysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate()
}

export function getJapaneseWeekday(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  if (!y || !m || !d) return WEEKDAYS_JA[new Date().getDay()]
  const dt = new Date(y, m - 1, d)
  return WEEKDAYS_JA[dt.getDay()] ?? ''
}

export function getYearFromDateString(dateStr: string, fallbackYear?: number): number {
  const year = Number(dateStr.slice(0, 4))
  return Number.isFinite(year) && year >= 1970 && year <= 2999
    ? year
    : (fallbackYear ?? new Date().getFullYear())
}

export function formatDisplayDate(dateStr: string, includeYear = false): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  if (!y || !m || !d) return dateStr
  const wd = getJapaneseWeekday(dateStr)
  return includeYear ? `${y}年${m}月${d}日（${wd}）` : `${m}月${d}日（${wd}）`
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

export function formatTodoDueDate(
  dueDate: string | null | undefined,
  today = getTodayDateString(),
  lang: 'ja' | 'en' = 'ja',
): { label: string; isUrgent: boolean; isOverdue: boolean; isToday: boolean } | null {
  if (!dueDate) return null
  const short = formatShortDate(dueDate)
  if (lang === 'en') {
    const { year, month, day } = parseDateParts(dueDate)
    const dt = new Date(year, month - 1, day)
    const wdEn = Number.isNaN(dt.getTime())
      ? ''
      : new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(dt)
    const withDayEn = wdEn ? `${short} (${wdEn})` : short
    if (dueDate < today) {
      return { label: `Overdue ${withDayEn}`, isUrgent: true, isOverdue: true, isToday: false }
    }
    if (dueDate === today) {
      return { label: `Today ${withDayEn}`, isUrgent: true, isOverdue: false, isToday: true }
    }
    return { label: withDayEn, isUrgent: false, isOverdue: false, isToday: false }
  }
  const wd = getJapaneseWeekday(dueDate)
  const withDay = `${short}（${wd}）`
  if (dueDate < today) {
    return { label: `期限切れ ${withDay}`, isUrgent: true, isOverdue: true, isToday: false }
  }
  if (dueDate === today) {
    return { label: `今日 ${withDay}`, isUrgent: true, isOverdue: false, isToday: true }
  }
  return { label: withDay, isUrgent: false, isOverdue: false, isToday: false }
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

function priorityRank(priority?: TodoPriority | null): number {
  if (priority === 'high') return 0
  if (priority === 'medium') return 1
  if (priority === 'low') return 2
  return 3
}

function dueBucket(dueDate: string | null | undefined, today: string): number {
  if (!dueDate) return 3 // no due date last
  if (dueDate < today) return 0 // overdue
  if (dueDate === today) return 1 // today
  return 2 // future
}

export function sortTodoItems(
  items: TodoItem[],
  sortKey: TodoSortKey,
  today = getTodayDateString(),
): TodoItem[] {
  return [...items].sort((a, b) => {
    const aCreated = a.createdAt || ''
    const bCreated = b.createdAt || ''
    if (sortKey === 'created') {
      return bCreated.localeCompare(aCreated)
    }

    if (sortKey === 'priority') {
      const pDiff = priorityRank(a.priority) - priorityRank(b.priority)
      if (pDiff !== 0) return pDiff
      const aDue = a.dueDate ?? '9999-12-31'
      const bDue = b.dueDate ?? '9999-12-31'
      if (aDue !== bDue) return aDue.localeCompare(bDue)
      return bCreated.localeCompare(aCreated)
    }

    // sortKey === 'due': overdue -> today -> future asc -> none; tie-break priority high->low->none
    const bDiff = dueBucket(a.dueDate, today) - dueBucket(b.dueDate, today)
    if (bDiff !== 0) return bDiff
    if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
      return a.dueDate.localeCompare(b.dueDate)
    }
    const pDiff = priorityRank(a.priority) - priorityRank(b.priority)
    if (pDiff !== 0) return pDiff
    return bCreated.localeCompare(aCreated)
  })
}

export function selectTodayTodos(todos: TodoItem[], today = getTodayDateString()): TodoItem[] {
  const eligible = todos.filter((todo) => {
    if (todo.syncStatus === 'deleted') return false
    if (todo.status === '完了') return false

    const isDueTodayOrOverdue = Boolean(todo.dueDate && todo.dueDate <= today)
    const isHighPriority = todo.priority === 'high'
    const isCreatedToday = Boolean(todo.createdAt && todo.createdAt.startsWith(today))

    return isDueTodayOrOverdue || isHighPriority || isCreatedToday
  })

  return sortTodoItems(eligible, 'due', today).slice(0, 5)
}

export function sortDiaryEntriesDesc(entries: DiaryEntry[]): DiaryEntry[] {
  return [...entries].sort((a, b) => {
    const aUnknown = Boolean(a.dateUnknown || !a.date)
    const bUnknown = Boolean(b.dateUnknown || !b.date)
    if (aUnknown !== bUnknown) return aUnknown ? 1 : -1
    if (!aUnknown && !bUnknown) {
      const dateCmp = b.date.localeCompare(a.date)
      if (dateCmp !== 0) return dateCmp
      const timeCmp = (b.time || '').localeCompare(a.time || '')
      if (timeCmp !== 0) return timeCmp
    }
    return b.updatedAt.localeCompare(a.updatedAt)
  })
}

export function formatDiariesForAi(entries: DiaryEntry[], scopeLabel: string): string {
  const ordered = [...entries].sort((a, b) => {
    const aUnknown = Boolean(a.dateUnknown || !a.date)
    const bUnknown = Boolean(b.dateUnknown || !b.date)
    if (aUnknown !== bUnknown) return aUnknown ? 1 : -1
    const dateCmp = (a.date || '').localeCompare(b.date || '')
    if (dateCmp !== 0) return dateCmp
    return (a.time || '').localeCompare(b.time || '')
  })

  const header = `# Logpia 日記まとめ（${scopeLabel}・${ordered.length}件）`
  const blocks = ordered.map((e) => {
    const heading =
      e.dateUnknown || !e.date
        ? '## 日付不明'
        : `## ${e.date}（${e.weekday}）${e.time ? e.time : ''}`
    const moodPart =
      e.mood !== null && e.mood !== undefined
        ? `気分: ${getMoodLabel(e.mood)}（${e.mood}/5）`
        : null
    const meta = [
      heading,
      moodPart,
      e.tags.length > 0 ? `タグ: ${e.tags.map((t) => `#${t}`).join(' ')}` : null,
    ]
      .filter(Boolean)
      .join(' | ')
    return `${meta}\n${e.body.trim()}`
  })

  return [header, '', ...blocks.flatMap((b) => [b, ''])].join('\n').trim()
}

export function splitCreatedAt(createdAt: string): { date: string; time: string } {
  const match = createdAt.match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{1,2}:\d{2}))?/)
  if (match) {
    return {
      date: match[1],
      time: match[2] ? match[2].padStart(5, '0') : '00:00',
    }
  }
  const now = getNowDateTime()
  return { date: now.date, time: now.time }
}

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

export function priorityDisplayTag(priority?: TodoPriority | null): string {
  return priorityToJa(priority)
}
