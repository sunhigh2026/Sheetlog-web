import {
  DIARY_SHEET_TITLE,
  TODO_SHEET_TITLE,
  parseOptionalMood,
  type SheetTabName,
} from '../../shared/sync'
import {
  DEFAULT_TAGS,
  normalizeCompletedAt,
  normalizeDueDate,
  normalizePriority,
  normalizeRepeat,
  type DiaryEntry,
  type MoodLevel,
  type SyncStatus,
  type TodoItem,
  type TodoStatus,
} from '../types/sheetlog'
import { generateUuid, getJapaneseWeekday, getYearFromDateString } from '../utils/date'

export const STORAGE_KEYS = {
  diary: 'logpia_diary_cache_v1',
  todo: 'logpia_todo_cache_v1',
  tags: 'logpia_tags_v1',
  spreadsheetUrl: 'logpia_spreadsheet_url_v1',
  folderUrl: 'logpia_folder_url_v1',
  lastSyncedAt: 'logpia_last_synced_v1',
  wasConnected: 'logpia_was_connected_v1',
  firstRecordTipDismissed: 'logpia_first_record_tip_dismissed_v1',
  guestMode: 'logpia_guest_mode',
  lastEmail: 'logpia_last_email_v1',
} as const

const KEYS = STORAGE_KEYS

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function normalizeSyncStatus(raw: unknown): SyncStatus {
  if (raw === 'synced' || raw === 'pending' || raw === 'deleted') return raw
  if (raw === 'pending_delete') return 'deleted'
  return 'pending'
}

function normalizeOptionalMood(raw: unknown): MoodLevel | null {
  if (raw === null || raw === undefined || raw === '') return null
  return parseOptionalMood(raw)
}

function readSheetMeta(item: Record<string, unknown>): {
  sheetYear?: number
  sheetTab?: SheetTabName
  sheetRowNumber?: number
  missingSheetId?: boolean
  originalBody?: string
} {
  const meta: {
    sheetYear?: number
    sheetTab?: SheetTabName
    sheetRowNumber?: number
    missingSheetId?: boolean
    originalBody?: string
  } = {}
  if (
    typeof item.sheetYear === 'number' &&
    Number.isInteger(item.sheetYear) &&
    item.sheetYear >= 1970 &&
    item.sheetYear <= 2999
  ) {
    meta.sheetYear = item.sheetYear
  }
  if (item.sheetTab === DIARY_SHEET_TITLE || item.sheetTab === TODO_SHEET_TITLE) {
    meta.sheetTab = item.sheetTab
  }
  if (
    typeof item.sheetRowNumber === 'number' &&
    Number.isInteger(item.sheetRowNumber) &&
    item.sheetRowNumber >= 2
  ) {
    meta.sheetRowNumber = item.sheetRowNumber
  }
  if (item.missingSheetId === true) {
    meta.missingSheetId = true
  }
  if (typeof item.originalBody === 'string') {
    meta.originalBody = item.originalBody
  }
  return meta
}

export function loadCachedDiary(): DiaryEntry[] {
  const rawList = safeReadJson<Array<Record<string, unknown>>>(KEYS.diary, [])
  if (!Array.isArray(rawList)) return []
  const nowIso = new Date().toISOString()

  return rawList
    .filter((item) => item && typeof item === 'object')
    .map((item) => {
      const dateUnknown = item.dateUnknown === true
      const rawDate = String(item.date ?? '').trim()
      const date = dateUnknown ? '' : rawDate || nowIso.slice(0, 10)
      const time = dateUnknown ? '' : String(item.time ?? '').trim()
      const rawTags = Array.isArray(item.tags)
        ? item.tags.map((t) => String(t).trim()).filter(Boolean)
        : []
      const meta = readSheetMeta(item)
      const year =
        meta.sheetYear ??
        (typeof item.year === 'number' && Number.isInteger(item.year)
          ? item.year
          : date
            ? getYearFromDateString(date)
            : Number(nowIso.slice(0, 4)))

      return {
        id: typeof item.id === 'string' && item.id ? item.id : generateUuid(),
        type: 'diary' as const,
        date,
        time,
        ...(dateUnknown ? { dateUnknown: true } : {}),
        weekday: dateUnknown
          ? ''
          : typeof item.weekday === 'string' && item.weekday
            ? item.weekday
            : date
              ? getJapaneseWeekday(date)
              : '',
        mood: normalizeOptionalMood(item.mood),
        tags: rawTags,
        body: String(item.body ?? ''),
        year,
        updatedAt: typeof item.updatedAt === 'string' && item.updatedAt ? item.updatedAt : nowIso,
        syncStatus: normalizeSyncStatus(item.syncStatus ?? item.syncState),
        ...meta,
      }
    })
}

export function saveCachedDiary(entries: DiaryEntry[]): void {
  try {
    if (entries.length === 0) {
      localStorage.removeItem(KEYS.diary)
      return
    }
    localStorage.setItem(KEYS.diary, JSON.stringify(entries))
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadCachedTodos(): TodoItem[] {
  const rawList = safeReadJson<Array<Record<string, unknown>>>(KEYS.todo, [])
  if (!Array.isArray(rawList)) return []
  const nowIso = new Date().toISOString()

  return rawList
    .filter((item) => item && typeof item === 'object')
    .map((item) => {
      const dateUnknown = item.dateUnknown === true
      const rawCreatedAt = String(item.createdAt ?? '').trim()
      const createdAt = dateUnknown ? '' : rawCreatedAt || `${nowIso.slice(0, 10)} 00:00`
      const status: TodoStatus = item.status === '完了' ? '完了' : '未完了'
      const rawTags = Array.isArray(item.tags)
        ? item.tags.map((t) => String(t).trim()).filter(Boolean)
        : []
      const meta = readSheetMeta(item)
      return {
        id: typeof item.id === 'string' && item.id ? item.id : generateUuid(),
        type: 'todo' as const,
        createdAt,
        ...(dateUnknown ? { dateUnknown: true } : {}),
        status,
        // Automatically migrate legacy must: true / 'Must' -> 'high'
        priority: normalizePriority(item.priority, item.must),
        dueDate: normalizeDueDate(item.dueDate),
        completedAt: status === '完了' ? normalizeCompletedAt(item.completedAt) : null,
        repeat: normalizeRepeat(item.repeat),
        tags: rawTags,
        content: String(item.content ?? ''),
        updatedAt: typeof item.updatedAt === 'string' && item.updatedAt ? item.updatedAt : nowIso,
        syncStatus: normalizeSyncStatus(item.syncStatus ?? item.syncState),
        ...meta,
      }
    })
}

export function saveCachedTodos(todos: TodoItem[]): void {
  try {
    if (todos.length === 0) {
      localStorage.removeItem(KEYS.todo)
      return
    }
    localStorage.setItem(KEYS.todo, JSON.stringify(todos))
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadSavedTags(): string[] {
  try {
    const raw = localStorage.getItem(KEYS.tags)
    if (raw === null) return DEFAULT_TAGS
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return DEFAULT_TAGS
    return Array.from(
      new Set(
        parsed
          .map((t) => String(t).trim().replace(/,/g, ''))
          .filter(Boolean),
      ),
    )
  } catch {
    return DEFAULT_TAGS
  }
}

export function saveTags(tags: string[]): void {
  const unique = Array.from(
    new Set(tags.map((t) => t.trim().replace(/,/g, '')).filter(Boolean)),
  )
  safeWriteJson(KEYS.tags, unique)
}

export function loadSpreadsheetUrl(): string | null {
  try {
    return localStorage.getItem(KEYS.spreadsheetUrl)
  } catch {
    return null
  }
}

export function saveSpreadsheetUrl(url: string | null): void {
  try {
    if (url) {
      localStorage.setItem(KEYS.spreadsheetUrl, url)
    } else {
      localStorage.removeItem(KEYS.spreadsheetUrl)
    }
  } catch {
    // Ignore
  }
}

export function loadFolderUrl(): string | null {
  try {
    return localStorage.getItem(KEYS.folderUrl)
  } catch {
    return null
  }
}

export function saveFolderUrl(url: string | null): void {
  try {
    if (url) {
      localStorage.setItem(KEYS.folderUrl, url)
    } else {
      localStorage.removeItem(KEYS.folderUrl)
    }
  } catch {
    // Ignore
  }
}

export function loadLastSyncedAt(): string | null {
  try {
    return localStorage.getItem(KEYS.lastSyncedAt)
  } catch {
    return null
  }
}

export function saveLastSyncedAt(iso: string | null): void {
  try {
    if (iso) {
      localStorage.setItem(KEYS.lastSyncedAt, iso)
    } else {
      localStorage.removeItem(KEYS.lastSyncedAt)
    }
  } catch {
    // Ignore
  }
}

export function loadWasConnected(): boolean {
  try {
    return localStorage.getItem(KEYS.wasConnected) === 'true'
  } catch {
    return false
  }
}

export function saveWasConnected(connected: boolean): void {
  try {
    localStorage.setItem(KEYS.wasConnected, connected ? 'true' : 'false')
  } catch {
    // Ignore
  }
}

export function loadFirstRecordTipDismissed(): boolean {
  try {
    return localStorage.getItem(KEYS.firstRecordTipDismissed) === 'true'
  } catch {
    return false
  }
}

export function saveFirstRecordTipDismissed(dismissed: boolean): void {
  try {
    localStorage.setItem(KEYS.firstRecordTipDismissed, dismissed ? 'true' : 'false')
  } catch {
    // Ignore
  }
}

export function loadGuestMode(): boolean {
  try {
    return localStorage.getItem(KEYS.guestMode) === 'true'
  } catch {
    return false
  }
}

export function saveGuestMode(enabled: boolean): void {
  try {
    if (enabled) {
      localStorage.setItem(KEYS.guestMode, 'true')
    } else {
      localStorage.removeItem(KEYS.guestMode)
    }
  } catch {
    // Ignore
  }
}

export function hasLocalUserData(): boolean {
  const diary = loadCachedDiary().some((d) => d.syncStatus !== 'deleted')
  if (diary) return true
  const todos = loadCachedTodos().some((t) => t.syncStatus !== 'deleted')
  return todos
}

export function loadLastEmail(): string | null {
  try {
    return localStorage.getItem(KEYS.lastEmail)
  } catch {
    return null
  }
}

export function saveLastEmail(email: string | null): void {
  try {
    if (email) {
      localStorage.setItem(KEYS.lastEmail, email)
    } else {
      localStorage.removeItem(KEYS.lastEmail)
    }
  } catch {
    // Ignore storage access errors gracefully
  }
}

export function clearSyncMetadataOnDisconnect(): void {
  saveSpreadsheetUrl(null)
  saveFolderUrl(null)
  saveLastSyncedAt(null)
  saveWasConnected(false)
  saveLastEmail(null)
}

/**
 * Shared-PC privacy protection: removes all Logpia cache and settings keys from localStorage.
 */
export function clearAllLocalData(): void {
  try {
    for (const key of Object.values(KEYS)) {
      localStorage.removeItem(key)
    }
  } catch {
    // Ignore storage access errors gracefully
  }
}
