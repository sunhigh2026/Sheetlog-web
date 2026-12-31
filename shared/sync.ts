export type AppLang = 'ja' | 'en'

export type MoodLevel = 1 | 2 | 3 | 4 | 5

export type SyncStatus = 'synced' | 'pending' | 'deleted'

export type TodoStatus = '未完了' | '完了'

export type TodoRepeat = 'daily' | 'weekly' | 'monthly'

export type SyncPriority = 'high' | 'medium' | 'low'

export const DIARY_SHEET_TITLE = '日記'
export const DIARY_SHEET_TITLE_EN = 'Diary'
export const TODO_SHEET_TITLE = 'ToDo'
export type SheetTabName =
  | typeof DIARY_SHEET_TITLE
  | typeof DIARY_SHEET_TITLE_EN
  | typeof TODO_SHEET_TITLE

export const DIARY_HEADERS = ['ID', '日時', '本文', 'タグ', '気分'] as const
export const DIARY_HEADERS_EN = ['ID', 'DateTime', 'Body', 'Tags', 'Mood'] as const
export const TODO_HEADERS_LEGACY = ['ID', '作成日時', '本文', 'タグ', '状態', '期限', '優先度'] as const
export const TODO_HEADERS = [
  'ID',
  '作成日時',
  '本文',
  'タグ',
  '状態',
  '期限',
  '優先度',
  '完了日時',
  '繰り返し',
] as const
export const TODO_HEADERS_EN_LEGACY = [
  'ID',
  'CreatedAt',
  'Body',
  'Tags',
  'Status',
  'DueDate',
  'Priority',
] as const
export const TODO_HEADERS_EN = [
  'ID',
  'CreatedAt',
  'Body',
  'Tags',
  'Status',
  'DueDate',
  'Priority',
  'CompletedAt',
  'Repeat',
] as const

export const SHEET_PROTECTION_DESCRIPTION =
  'Logpia同期用シートです。列の削除や並び替えはせず、集計は別タブで行ってください。'
export const SHEET_PROTECTION_DESCRIPTION_EN =
  'Logpia sync sheet. Do not delete or reorder columns; add summaries in a separate tab.'

export function isDiaryTabName(name: string): name is typeof DIARY_SHEET_TITLE | typeof DIARY_SHEET_TITLE_EN {
  return name === DIARY_SHEET_TITLE || name === DIARY_SHEET_TITLE_EN
}

export function getDiarySheetTitle(lang: AppLang): typeof DIARY_SHEET_TITLE | typeof DIARY_SHEET_TITLE_EN {
  return lang === 'en' ? DIARY_SHEET_TITLE_EN : DIARY_SHEET_TITLE
}

export function getProtectionDescription(lang: AppLang): string {
  return lang === 'en' ? SHEET_PROTECTION_DESCRIPTION_EN : SHEET_PROTECTION_DESCRIPTION
}

/**
 * Single source of truth for column positions derived directly from DIARY_HEADERS / TODO_HEADERS.
 * Never hardcode numeric column indices elsewhere in the codebase.
 */
export const DIARY_COL = {
  ID: DIARY_HEADERS.indexOf('ID'),
  DATETIME: DIARY_HEADERS.indexOf('日時'),
  BODY: DIARY_HEADERS.indexOf('本文'),
  TAGS: DIARY_HEADERS.indexOf('タグ'),
  MOOD: DIARY_HEADERS.indexOf('気分'),
} as const

export const TODO_COL = {
  ID: TODO_HEADERS.indexOf('ID'),
  CREATED_AT: TODO_HEADERS.indexOf('作成日時'),
  BODY: TODO_HEADERS.indexOf('本文'),
  TAGS: TODO_HEADERS.indexOf('タグ'),
  STATUS: TODO_HEADERS.indexOf('状態'),
  DUE_DATE: TODO_HEADERS.indexOf('期限'),
  PRIORITY: TODO_HEADERS.indexOf('優先度'),
  COMPLETED_AT: TODO_HEADERS.indexOf('完了日時'),
  REPEAT: TODO_HEADERS.indexOf('繰り返し'),
} as const

export function getTabHeaders(tabName: SheetTabName, lang: AppLang): readonly string[] {
  if (isDiaryTabName(tabName)) {
    return lang === 'en' ? DIARY_HEADERS_EN : DIARY_HEADERS
  }
  return lang === 'en' ? TODO_HEADERS_EN : TODO_HEADERS
}

export function getExpectedHeaders(tabName: SheetTabName): readonly string[] {
  if (tabName === DIARY_SHEET_TITLE_EN) return DIARY_HEADERS_EN
  if (tabName === DIARY_SHEET_TITLE) return DIARY_HEADERS
  return TODO_HEADERS
}

export function getTabEndColumnLetter(tabName: SheetTabName): string {
  const colCount = getExpectedHeaders(tabName).length
  return String.fromCharCode('A'.charCodeAt(0) + colCount - 1)
}

/**
 * Detect whether a sheet tab uses the Japanese (`ja`) or English (`en`) header schema.
 * Accepts both legacy 7-column and extended 9-column ToDo headers for seamless migration.
 * Returns `null` when row 1 is non-empty and matches neither supported schema.
 */
export function detectTabSchemaLang(
  tabName: SheetTabName,
  headerRow: unknown[],
  fallbackLang?: AppLang,
): AppLang | null {
  if (headerRow.length === 0 || isRowEmpty(headerRow)) {
    if (fallbackLang) return fallbackLang
    return tabName === DIARY_SHEET_TITLE_EN ? 'en' : 'ja'
  }
  if (isDiaryTabName(tabName)) {
    if (validateTabHeader(headerRow, DIARY_HEADERS)) return 'ja'
    if (validateTabHeader(headerRow, DIARY_HEADERS_EN)) return 'en'
    return null
  }
  if (validateTabHeader(headerRow, TODO_HEADERS)) return 'ja'
  if (validateTabHeader(headerRow, TODO_HEADERS_EN)) return 'en'
  if (validateTabHeader(headerRow, TODO_HEADERS_LEGACY)) return 'ja'
  if (validateTabHeader(headerRow, TODO_HEADERS_EN_LEGACY)) return 'en'
  return null
}

/**
 * Build a map from trimmed header column name -> 0-based column index.
 * Falls back to expected header positions when headerRow is empty.
 */
export function buildHeaderIndex(
  headerRow: unknown[],
  expected: readonly string[],
): Map<string, number> {
  const map = new Map<string, number>()
  if (headerRow.length === 0 || isRowEmpty(headerRow)) {
    expected.forEach((name, idx) => map.set(name, idx))
    return map
  }
  headerRow.forEach((cell, idx) => {
    const name = String(cell ?? '').trim()
    if (name && !map.has(name)) {
      map.set(name, idx)
    }
  })
  return map
}

export function getCellByHeader(
  row: unknown[],
  headerIndex: Map<string, number>,
  headerName: string,
  fallbackIndex: number,
): unknown {
  const idx = headerIndex.get(headerName)
  return row[idx !== undefined ? idx : fallbackIndex]
}

export function getCellByHeaders(
  row: unknown[],
  headerIndex: Map<string, number>,
  headerNames: readonly string[],
  fallbackIndex: number,
): unknown {
  for (const name of headerNames) {
    const idx = headerIndex.get(name)
    if (idx !== undefined) return row[idx]
  }
  return row[fallbackIndex]
}

/**
 * Unified record exchanged with Cloudflare Workers `/api/sync/*`.
 * - `日記` / `Diary` tab (A-E): ID / 日時(DateTime) / 本文(Body) / タグ(Tags) / 気分(Mood)
 * - `ToDo` tab (A-I): ID / 作成日時(CreatedAt) / 本文(Body) / タグ(Tags) / 状態(Status) / 期限(DueDate) / 優先度(Priority) / 完了日時(CompletedAt) / 繰り返し(Repeat)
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
  completedAt?: string | null // YYYY-MM-DD HH:mm or null
  repeat?: TodoRepeat | null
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
  createdNewSpreadsheet?: boolean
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

export function priorityToSheetValue(
  priority: SyncPriority | null | undefined,
  lang: AppLang,
): string {
  if (lang === 'en') {
    if (priority === 'high') return 'High'
    if (priority === 'medium') return 'Medium'
    if (priority === 'low') return 'Low'
    return ''
  }
  return priorityToJa(priority)
}

export function statusToSheetValue(status: TodoStatus | undefined, lang: AppLang): string {
  const isDone = status === '完了'
  if (lang === 'en') return isDone ? 'Done' : 'Open'
  return isDone ? '完了' : '未完了'
}

export function repeatToSheetValue(
  repeat: TodoRepeat | null | undefined,
  lang: AppLang,
): string {
  if (repeat === 'daily') return lang === 'en' ? 'Daily' : '毎日'
  if (repeat === 'weekly') return lang === 'en' ? 'Weekly' : '毎週'
  if (repeat === 'monthly') return lang === 'en' ? 'Monthly' : '毎月'
  return ''
}

/**
 * Normalize repeat values from either JA or EN sheets (`毎日`/`Daily`, `毎週`/`Weekly`, `毎月`/`Monthly`).
 * Returns `null` for empty or unrecognized values.
 */
export function normalizeRepeat(raw: unknown): TodoRepeat | null {
  if (raw === null || raw === undefined) return null
  const s = String(raw).trim().toLowerCase()
  if (!s || s === 'なし' || s === 'none' || s === '-') return null
  if (s === 'daily' || s === '毎日') return 'daily'
  if (s === 'weekly' || s === '毎週') return 'weekly'
  if (s === 'monthly' || s === '毎月') return 'monthly'
  return null
}

/**
 * Normalize optional completion timestamp into `YYYY-MM-DD HH:mm` (or `YYYY-MM-DD` when time omitted).
 * Returns `null` for empty or unparseable values.
 */
export function normalizeCompletedAt(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null
  const s = String(raw).trim()
  if (!s) return null
  const parsed = parseOptionalDateTime(s)
  if (parsed.dateUnknown || !parsed.date) return null
  return parsed.time ? `${parsed.date} ${parsed.time}` : parsed.date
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
 * Prefix-based row-1 schema validator: requires Web-managed leading columns to match name and order,
 * while safely allowing unknown extension columns appended to the right (e.g. Android app columns).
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
  const lower = s.toLowerCase()
  if (s === 'つらい' || lower === 'rough') return 1
  if (s === 'いまいち' || lower === 'low') return 2
  if (s === 'ふつう' || lower === 'okay') return 3
  if (s === 'よい' || lower === 'good') return 4
  if (s === '最高' || lower === 'great') return 5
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
    if (!isDiaryTabName(String(r.sheetTab)) && r.sheetTab !== TODO_SHEET_TITLE) {
      return null
    }
    sheetTab = r.sheetTab as SheetTabName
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
    const rawStatus = String(r.status ?? '').trim()
    const status: TodoStatus =
      rawStatus === '完了' || rawStatus.toLowerCase() === 'done' ? '完了' : '未完了'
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
      completedAt: status === '完了' ? normalizeCompletedAt(r.completedAt) : null,
      repeat: normalizeRepeat(r.repeat),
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

/**
 * Serialize a SyncRecord into a Sheets row array aligned with DIARY_HEADERS / TODO_HEADERS
 * (both JA and EN schemas share the exact same column indices) using the target sheet's language.
 */
export function recordToRow(
  record: SyncRecord,
  lang: AppLang = 'ja',
): (string | number)[] {
  const dateTime = record.dateUnknown
    ? ''
    : record.time
      ? `${record.date} ${record.time}`
      : record.date

  if (record.type === 'todo') {
    const row = new Array<string | number>(TODO_HEADERS.length).fill('')
    row[TODO_COL.ID] = record.id
    row[TODO_COL.CREATED_AT] = dateTime
    row[TODO_COL.BODY] = record.body
    row[TODO_COL.TAGS] = record.tags.join(',')
    row[TODO_COL.STATUS] = statusToSheetValue(record.status, lang)
    row[TODO_COL.DUE_DATE] = record.dueDate ? record.dueDate : ''
    row[TODO_COL.PRIORITY] = priorityToSheetValue(record.priority, lang)
    row[TODO_COL.COMPLETED_AT] =
      record.status === '完了' && record.completedAt ? record.completedAt : ''
    row[TODO_COL.REPEAT] = repeatToSheetValue(record.repeat, lang)
    return row
  }

  const row = new Array<string | number>(DIARY_HEADERS.length).fill('')
  row[DIARY_COL.ID] = record.id
  row[DIARY_COL.DATETIME] = dateTime
  row[DIARY_COL.BODY] = record.body
  row[DIARY_COL.TAGS] = record.tags.join(',')
  row[DIARY_COL.MOOD] = record.mood !== null && record.mood !== undefined ? Number(record.mood) : ''
  return row
}

/**
 * Parse a single 日記 / Diary sheet row into a SyncRecord using bilingual header-name lookup.
 */
export function diaryFromRow(
  row: unknown[],
  headerIndex: Map<string, number>,
  year: number,
  rowNum: number,
  syncedAt: string,
  tabName: typeof DIARY_SHEET_TITLE | typeof DIARY_SHEET_TITLE_EN = DIARY_SHEET_TITLE,
): SyncRecord {
  const rawId = String(getCellByHeaders(row, headerIndex, ['ID'], DIARY_COL.ID) ?? '').trim()
  const missingSheetId = !rawId
  const parsedDt = parseOptionalDateTime(
    getCellByHeaders(row, headerIndex, ['日時', 'DateTime'], DIARY_COL.DATETIME),
  )
  const body = String(getCellByHeaders(row, headerIndex, ['本文', 'Body'], DIARY_COL.BODY) ?? '')
  const tags = parseTags(getCellByHeaders(row, headerIndex, ['タグ', 'Tags'], DIARY_COL.TAGS))
  const mood = parseOptionalMood(
    getCellByHeaders(row, headerIndex, ['気分', 'Mood'], DIARY_COL.MOOD),
  )

  return {
    id: rawId || `row_${year}_diary_${rowNum}`,
    type: 'diary',
    date: parsedDt.date,
    time: parsedDt.time,
    ...(parsedDt.dateUnknown ? { dateUnknown: true } : {}),
    body,
    tags,
    mood,
    dueDate: null,
    priority: null,
    updatedAt: syncedAt,
    syncStatus: 'synced',
    sheetYear: year,
    sheetTab: tabName,
    sheetRowNumber: rowNum,
    ...(missingSheetId ? { missingSheetId: true, originalBody: body } : {}),
  }
}

/**
 * Parse a single ToDo sheet row into a SyncRecord using bilingual header-name lookup.
 */
export function todoFromRow(
  row: unknown[],
  headerIndex: Map<string, number>,
  year: number,
  rowNum: number,
  syncedAt: string,
): SyncRecord {
  const rawId = String(getCellByHeaders(row, headerIndex, ['ID'], TODO_COL.ID) ?? '').trim()
  const missingSheetId = !rawId
  const parsedDt = parseOptionalDateTime(
    getCellByHeaders(row, headerIndex, ['作成日時', 'CreatedAt'], TODO_COL.CREATED_AT),
  )
  const body = String(getCellByHeaders(row, headerIndex, ['本文', 'Body'], TODO_COL.BODY) ?? '')
  const tags = parseTags(getCellByHeaders(row, headerIndex, ['タグ', 'Tags'], TODO_COL.TAGS))
  const rawStatus = String(
    getCellByHeaders(row, headerIndex, ['状態', 'Status'], TODO_COL.STATUS) ?? '',
  ).trim()
  const status: TodoStatus =
    rawStatus === '完了' || rawStatus.toLowerCase() === 'done' ? '完了' : '未完了'
  const dueDate = normalizeDueDate(
    getCellByHeaders(row, headerIndex, ['期限', 'DueDate'], TODO_COL.DUE_DATE),
  )
  const priority = normalizePriority(
    getCellByHeaders(row, headerIndex, ['優先度', 'Priority'], TODO_COL.PRIORITY),
  )
  const completedAtColIdx =
    headerIndex.get('完了日時') ?? headerIndex.get('CompletedAt')
  const repeatColIdx =
    headerIndex.get('繰り返し') ?? headerIndex.get('Repeat')
  const completedAt =
    completedAtColIdx !== undefined ? normalizeCompletedAt(row[completedAtColIdx]) : null
  const repeat =
    repeatColIdx !== undefined ? normalizeRepeat(row[repeatColIdx]) : null

  return {
    id: rawId || `row_${year}_todo_${rowNum}`,
    type: 'todo',
    date: parsedDt.date,
    time: parsedDt.time,
    ...(parsedDt.dateUnknown ? { dateUnknown: true } : {}),
    body,
    tags,
    status,
    dueDate,
    priority,
    completedAt: status === '完了' ? completedAt : null,
    repeat,
    updatedAt: syncedAt,
    syncStatus: 'synced',
    sheetYear: year,
    sheetTab: TODO_SHEET_TITLE,
    sheetRowNumber: rowNum,
    ...(missingSheetId ? { missingSheetId: true, originalBody: body } : {}),
  }
}
