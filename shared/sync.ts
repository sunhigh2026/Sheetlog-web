export type MoodLevel = 1 | 2 | 3 | 4 | 5

export type SyncStatus = 'synced' | 'pending' | 'deleted'

export type TodoStatus = '未完了' | '完了'

export type SyncPriority = 'high' | 'medium' | 'low'

export const DIARY_SHEET_TITLE = '日記'
export const TODO_SHEET_TITLE = 'ToDo'
export type SheetTabName = typeof DIARY_SHEET_TITLE | typeof TODO_SHEET_TITLE

export const DIARY_HEADERS = ['ID', '日時', '本文', 'タグ', '気分'] as const
export const TODO_HEADERS = ['ID', '作成日時', '本文', 'タグ', '状態', '期限', '優先度'] as const
export const SHEET_PROTECTION_DESCRIPTION =
  'Logpia同期用シートです。列の削除や並び替えはせず、集計は別タブで行ってください。'

/**
 * Unified record exchanged with Cloudflare Workers `/api/sync/*`.
 * - `日記` tab (A-E): ID / 日時 / 本文 / タグ / 気分
 * - `ToDo` tab (A-G): ID / 作成日時 / 本文 / タグ / 状態 / 期限 / 優先度
 */
export interface SyncRecord {
  id: string
  type: 'diary' | 'todo'
  date: string // YYYY-MM-DD, or '' when dateUnknown is true
  time: string // HH:mm, or '' when omitted / dateUnknown
  dateUnknown?: boolean
  body: string
  tags: string[]
  mood?: MoodLevel | null
  status?: TodoStatus
  dueDate?: string | null
  priority?: SyncPriority | null
  updatedAt: string // ISO 8601
  syncStatus: SyncStatus
  sheetYear?: number
  sheetTab?: SheetTabName
  sheetRowNumber?: number
  missingSheetId?: boolean
  originalBody?: string
}

export interface PullYearResponse {
  year: number
  availableYears: number[]
  records: SyncRecord[]
  prevYear?: number
  prevYearIncompleteTodos?: SyncRecord[]
  hasLegacyTabs?: boolean
  spreadsheetId: string | null
  spreadsheetUrl: string | null
  todoSpreadsheetId?: string | null
  todoSpreadsheetUrl?: string | null
  folderId: string | null
  folderUrl: string | null
  syncedAt: string
}

const MAX_ID_LENGTH = 128
const MAX_BODY_LENGTH = 10_000
const MAX_TAGS_COUNT = 50
const MAX_TAG_LENGTH = 64
const MAX_UPDATED_AT_LENGTH = 64

export function priorityToJa(priority?: SyncPriority | null): string {
  if (priority === 'high') return '高'
  if (priority === 'medium') return '中'
  if (priority === 'low') return '低'
  return ''
}

/**
 * Compatibility normalizer for priority values (auto-migrates legacy `must: true` / `'Must'`).
 */
export function normalizePriority(raw: unknown, legacyMust?: unknown): SyncPriority | null {
  if (legacyMust === true) return 'high'
  const s = String(raw ?? '').trim().toLowerCase()
  if (s === 'high' || s === '高' || s === 'must') return 'high'
  if (s === 'medium' || s === '中') return 'medium'
  if (s === 'low' || s === '低') return 'low'
  return null
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1970 || year > 2999 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false
  }
  const dt = new Date(Date.UTC(year, month - 1, day))
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  )
}

/**
 * Strict row-1 schema validator: requires all expected columns to match name and order.
 */
export function validateTabHeader(headerRow: unknown[], expected: readonly string[]): boolean {
  if (headerRow.length < expected.length) return false
  for (let i = 0; i < expected.length; i += 1) {
    if (String(headerRow[i] ?? '').trim() !== expected[i]) {
      return false
    }
  }
  return true
}

export function isRowEmpty(row: unknown[]): boolean {
  return row.every((cell) => String(cell ?? '').trim() === '')
}

/**
 * Normalize due date strings (`YYYY-MM-DD`, `YYYY/M/D`, `YYYY年M月D日`).
 * Returns `null` for empty/none placeholders or ANY unparseable value.
 */
export function normalizeDueDate(raw: unknown): string | null {
  const s = String(raw ?? '').trim()
  if (!s || s === 'なし' || s === '-') return null

  const match =
    s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/) ??
    s.match(/^(\d{4})年(\d{1,2})月(\d{1,2})日$/)
  if (!match) return null

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (!isValidCalendarDate(year, month, day)) return null

  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/**
 * Parse optional mood cell. Empty or unparseable values stay `null` (never defaulted to 3).
 */
export function parseOptionalMood(raw: unknown): MoodLevel | null {
  if (raw === null || raw === undefined) return null
  const s = String(raw).trim()
  if (!s) return null
  const n = Number(s)
  if (n === 1 || n === 2 || n === 3 || n === 4 || n === 5) return n
  if (s === 'つらい') return 1
  if (s === 'いまいち') return 2
  if (s === 'ふつう') return 3
  if (s === 'よい') return 4
  if (s === '最高') return 5
  return null
}

/**
 * Parse optional date/time cell. Empty or invalid values return `dateUnknown: true`
 * with empty `date` and `time` instead of fabricating placeholder dates like Jan 1 00:00.
 */
export function parseOptionalDateTime(raw: unknown): {
  date: string
  time: string
  dateUnknown: boolean
} {
  const s = String(raw ?? '').trim()
  if (!s) {
    return { date: '', time: '', dateUnknown: true }
  }
  const match =
    s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T]+(\d{1,2}):(\d{1,2})(?::\d{1,2})?)?$/) ??
    s.match(/^(\d{4})年(\d{1,2})月(\d{1,2})日(?:\s+(\d{1,2}):(\d{1,2})(?::\d{1,2})?)?$/)
  if (!match) {
    return { date: '', time: '', dateUnknown: true }
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (!isValidCalendarDate(year, month, day)) {
    return { date: '', time: '', dateUnknown: true }
  }

  const date = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  if (match[4] === undefined || match[5] === undefined) {
    return { date, time: '', dateUnknown: false }
  }

  const hour = Number(match[4])
  const minute = Number(match[5])
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return { date: '', time: '', dateUnknown: true }
  }

  return {
    date,
    time: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    dateUnknown: false,
  }
}

export function parseTags(raw: unknown): string[] {
  if (typeof raw !== 'string' || !raw.trim()) return []
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

export function getYearFromDateString(dateStr: string, fallbackYear?: number): number {
  const year = Number(dateStr.slice(0, 4))
  if (Number.isInteger(year) && year >= 1970 && year <= 2999) {
    return year
  }
  return fallbackYear ?? new Date().getFullYear()
}

function isStrictDateString(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return false
  return isValidCalendarDate(Number(match[1]), Number(match[2]), Number(match[3]))
}

function isStrictTimeOrEmptyString(raw: unknown): raw is string {
  if (raw === '') return true
  if (typeof raw !== 'string') return false
  const match = raw.match(/^(\d{2}):(\d{2})$/)
  if (!match) return false
  const h = Number(match[1])
  const m = Number(match[2])
  return h >= 0 && h <= 23 && m >= 0 && m <= 59
}

export function validateSyncRecord(raw: unknown): SyncRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>

  if (typeof r.id !== 'string') return null
  const id = r.id.trim()
  if (!id || id.length > MAX_ID_LENGTH) return null

  if (r.type !== 'diary' && r.type !== 'todo') return null

  const dateUnknown = r.dateUnknown === true
  if (dateUnknown) {
    if (r.date !== '' || r.time !== '') return null
  } else {
    if (!isStrictDateString(r.date)) return null
    if (!isStrictTimeOrEmptyString(r.time)) return null
  }

  if (typeof r.body !== 'string' || r.body.length > MAX_BODY_LENGTH) return null

  if (!Array.isArray(r.tags) || r.tags.length > MAX_TAGS_COUNT) return null
  const tags: string[] = []
  for (const rawTag of r.tags) {
    if (typeof rawTag !== 'string') return null
    const cleaned = rawTag.trim().replace(/,/g, '')
    if (!cleaned) continue
    if (cleaned.length > MAX_TAG_LENGTH) return null
    tags.push(cleaned)
  }

  if (r.syncStatus !== 'synced' && r.syncStatus !== 'pending' && r.syncStatus !== 'deleted') {
    return null
  }
  if (
    typeof r.updatedAt !== 'string' ||
    !r.updatedAt.trim() ||
    r.updatedAt.length > MAX_UPDATED_AT_LENGTH
  ) {
    return null
  }

  let sheetYear: number | undefined
  if (r.sheetYear !== undefined) {
    if (
      typeof r.sheetYear !== 'number' ||
      !Number.isInteger(r.sheetYear) ||
      r.sheetYear < 1970 ||
      r.sheetYear > 2999
    ) {
      return null
    }
    sheetYear = r.sheetYear
  }

  let sheetTab: SheetTabName | undefined
  if (r.sheetTab !== undefined) {
    if (r.sheetTab !== DIARY_SHEET_TITLE && r.sheetTab !== TODO_SHEET_TITLE) {
      return null
    }
    sheetTab = r.sheetTab
  }

  let sheetRowNumber: number | undefined
  if (r.sheetRowNumber !== undefined) {
    if (
      typeof r.sheetRowNumber !== 'number' ||
      !Number.isInteger(r.sheetRowNumber) ||
      r.sheetRowNumber < 2
    ) {
      return null
    }
    sheetRowNumber = r.sheetRowNumber
  }

  const missingSheetId = r.missingSheetId === true ? true : undefined

  let originalBody: string | undefined
  if (r.originalBody !== undefined) {
    if (typeof r.originalBody !== 'string' || r.originalBody.length > MAX_BODY_LENGTH) {
      return null
    }
    originalBody = r.originalBody
  }

  const meta = {
    ...(sheetYear !== undefined ? { sheetYear } : {}),
    ...(sheetTab !== undefined ? { sheetTab } : {}),
    ...(sheetRowNumber !== undefined ? { sheetRowNumber } : {}),
    ...(missingSheetId ? { missingSheetId } : {}),
    ...(originalBody !== undefined ? { originalBody } : {}),
  }

  if (r.type === 'todo') {
    const status: TodoStatus = r.status === '完了' ? '完了' : '未完了'
    return {
      id,
      type: 'todo',
      date: r.date,
      time: r.time,
      ...(dateUnknown ? { dateUnknown: true } : {}),
      body: r.body,
      tags,
      status,
      dueDate: normalizeDueDate(r.dueDate),
      priority: normalizePriority(r.priority),
      updatedAt: r.updatedAt,
      syncStatus: r.syncStatus,
      ...meta,
    }
  }

  let mood: MoodLevel | null = null
  if (r.mood === null || r.mood === undefined) {
    mood = null
  } else if (r.mood === 1 || r.mood === 2 || r.mood === 3 || r.mood === 4 || r.mood === 5) {
    mood = r.mood
  } else {
    return null
  }

  return {
    id,
    type: 'diary',
    date: r.date,
    time: r.time,
    ...(dateUnknown ? { dateUnknown: true } : {}),
    body: r.body,
    tags,
    mood,
    dueDate: null,
    priority: null,
    updatedAt: r.updatedAt,
    syncStatus: r.syncStatus,
    ...meta,
  }
}
