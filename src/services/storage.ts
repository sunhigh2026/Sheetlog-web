import {
  DEFAULT_TAGS,
  normalizeDueDate,
  normalizePriority,
  type DiaryEntry,
  type MoodLevel,
  type SyncStatus,
  type TodoItem,
  type TodoStatus,
} from '../types/sheetlog'
import { generateUuid, getJapaneseWeekday, getYearFromDateString } from '../utils/date'

const KEYS = {
  diary: 'sheetlog_diary_cache_v1',
  todo: 'sheetlog_todo_cache_v1',
  tags: 'sheetlog_tags_v1',
  spreadsheetUrl: 'sheetlog_spreadsheet_url_v1',
  folderUrl: 'sheetlog_folder_url_v1',
  lastSyncedAt: 'sheetlog_last_synced_v1',
  wasConnected: 'sheetlog_was_connected_v1',
  firstRecordTipDismissed: 'sheetlog_first_record_tip_dismissed_v1',
  guestMode: 'sheetlog_guest_mode',
} as const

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

function normalizeMood(raw: unknown): MoodLevel {
  const n = Number(raw)
  if (n === 1 || n === 2 || n === 3 || n === 4 || n === 5) return n
  return 3
}

export function loadCachedDiary(): DiaryEntry[] {
  const rawList = safeReadJson<Array<Record<string, unknown>>>(KEYS.diary, [])
  if (!Array.isArray(rawList)) return []
  const nowIso = new Date().toISOString()

  return rawList
    .filter((item) => item && typeof item === 'object')
    .map((item) => {
      const date = String(item.date ?? '').trim() || nowIso.slice(0, 10)
      const time = String(item.time ?? '').trim() || '00:00'
      const rawTags = Array.isArray(item.tags) ? item.tags.map((t) => String(t).trim()).filter(Boolean) : []
      return {
        id: typeof item.id === 'string' && item.id ? item.id : generateUuid(),
        type: 'diary' as const,
        date,
        time,
        weekday: typeof item.weekday === 'string' && item.weekday ? item.weekday : getJapaneseWeekday(date),
        mood: normalizeMood(item.mood),
        tags: rawTags,
        body: String(item.body ?? ''),
        year: getYearFromDateString(date),
        updatedAt: typeof item.updatedAt === 'string' && item.updatedAt ? item.updatedAt : nowIso,
        syncStatus: normalizeSyncStatus(item.syncStatus ?? item.syncState),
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
      const createdAt = String(item.createdAt ?? '').trim() || `${nowIso.slice(0, 10)} 00:00`
      const status: TodoStatus = item.status === '完了' ? '完了' : '未完了'
      const rawTags = Array.isArray(item.tags) ? item.tags.map((t) => String(t).trim()).filter(Boolean) : []
      return {
        id: typeof item.id === 'string' && item.id ? item.id : generateUuid(),
        type: 'todo' as const,
        createdAt,
        status,
        // Automatically migrate legacy must: true / 'Must' -> 'high'
        priority: normalizePriority(item.priority, item.must),
        dueDate: normalizeDueDate(item.dueDate),
        tags: rawTags,
        content: String(item.content ?? ''),
        updatedAt: typeof item.updatedAt === 'string' && item.updatedAt ? item.updatedAt : nowIso,
        syncStatus: normalizeSyncStatus(item.syncStatus ?? item.syncState),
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

export function clearSyncMetadataOnDisconnect(): void {
  saveSpreadsheetUrl(null)
  saveFolderUrl(null)
  saveLastSyncedAt(null)
  saveWasConnected(false)
}

/**
 * Shared-PC privacy protection: removes all SheetLog cache and settings keys from localStorage.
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
