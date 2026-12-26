export type MoodLevel = 1 | 2 | 3 | 4 | 5

export type SyncStatus = 'synced' | 'pending' | 'deleted'

export type TodoStatus = '未完了' | '完了'

export type SyncPriority = 'high' | 'medium' | 'low'

/**
 * Unified A-H spreadsheet record exchanged with Cloudflare Workers `/api/sync/*`.
 * Columns: A=ID, B=日時, C=種別, D=本文, E=タグ, F=気分・状態, G=期限, H=優先度
 */
export interface SyncRecord {
  id: string
  type: 'diary' | 'todo'
  date: string // YYYY-MM-DD
  time: string // HH:mm
  body: string
  tags: string[]
  mood?: MoodLevel
  status?: TodoStatus
  dueDate?: string | null
  priority?: SyncPriority | null
  updatedAt: string // ISO 8601
  syncStatus: SyncStatus
}

export interface PullYearResponse {
  year: number
  records: SyncRecord[]
  spreadsheetId: string | null
  spreadsheetUrl: string | null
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

export function parseMood(raw: unknown): MoodLevel {
  const n = Number(raw)
  if (n === 1 || n === 2 || n === 3 || n === 4 || n === 5) return n
  return 3
}

export function parseTags(raw: unknown): string[] {
  if (typeof raw !== 'string' || !raw.trim()) return []
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

export function parseDateTime(raw: unknown, fallbackYear: number): { date: string; time: string } {
  const s = String(raw ?? '').trim()
  const match = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{1,2}))?/)
  if (match) {
    const year = Number(match[1])
    const month = Number(match[2])
    const day = Number(match[3])
    if (isValidCalendarDate(year, month, day)) {
      const hour = Math.max(0, Math.min(23, Number(match[4] ?? 0)))
      const minute = Math.max(0, Math.min(59, Number(match[5] ?? 0)))
      return {
        date: `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        time: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
      }
    }
  }
  return { date: `${fallbackYear}-01-01`, time: '00:00' }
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

function isStrictTimeString(raw: unknown): raw is string {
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
  if (!isStrictDateString(r.date)) return null
  if (!isStrictTimeString(r.time)) return null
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

  if (r.type === 'todo') {
    const status: TodoStatus = r.status === '完了' ? '完了' : '未完了'
    return {
      id,
      type: 'todo',
      date: r.date,
      time: r.time,
      body: r.body,
      tags,
      status,
      dueDate: normalizeDueDate(r.dueDate),
      priority: normalizePriority(r.priority),
      updatedAt: r.updatedAt,
      syncStatus: r.syncStatus,
    }
  }

  return {
    id,
    type: 'diary',
    date: r.date,
    time: r.time,
    body: r.body,
    tags,
    mood: parseMood(r.mood),
    dueDate: null,
    priority: null,
    updatedAt: r.updatedAt,
    syncStatus: r.syncStatus,
  }
}
