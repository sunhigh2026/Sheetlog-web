import { DEFAULT_TAGS, type DiaryEntry, type DriveCacheIds, type TodoItem } from '../types/sheetlog'

const KEYS = {
  diary: 'sheetlog_diary_cache_v1',
  todo: 'sheetlog_todo_cache_v1',
  tags: 'sheetlog_tags_v1',
  driveIds: 'sheetlog_drive_ids_v1',
  lastSyncedAt: 'sheetlog_last_synced_v1',
  wasConnected: 'sheetlog_was_connected_v1',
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

export function loadCachedDiary(): DiaryEntry[] {
  return safeReadJson<DiaryEntry[]>(KEYS.diary, [])
}

export function saveCachedDiary(entries: DiaryEntry[]): void {
  safeWriteJson(KEYS.diary, entries)
}

export function loadCachedTodos(): TodoItem[] {
  return safeReadJson<TodoItem[]>(KEYS.todo, [])
}

export function saveCachedTodos(todos: TodoItem[]): void {
  safeWriteJson(KEYS.todo, todos)
}

export function loadSavedTags(): string[] {
  const tags = safeReadJson<string[]>(KEYS.tags, DEFAULT_TAGS)
  return Array.isArray(tags) && tags.length > 0 ? tags : DEFAULT_TAGS
}

export function saveTags(tags: string[]): void {
  const unique = Array.from(new Set(tags.map((t) => t.trim()).filter(Boolean)))
  safeWriteJson(KEYS.tags, unique)
}

export function loadDriveCacheIds(): DriveCacheIds {
  const cached = safeReadJson<DriveCacheIds>(KEYS.driveIds, { diaryFiles: {} })
  return {
    folderId: cached.folderId,
    todoFileId: cached.todoFileId,
    diaryFiles: cached.diaryFiles ?? {},
  }
}

export function saveDriveCacheIds(ids: DriveCacheIds): void {
  safeWriteJson(KEYS.driveIds, ids)
}

export function clearDriveCacheIds(): void {
  try {
    localStorage.removeItem(KEYS.driveIds)
    localStorage.removeItem(KEYS.lastSyncedAt)
    localStorage.removeItem(KEYS.wasConnected)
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

export function saveLastSyncedAt(iso: string): void {
  try {
    localStorage.setItem(KEYS.lastSyncedAt, iso)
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

export function clearSyncedEntriesOnDisconnect(): void {
  clearDriveCacheIds()
  // Keep nothing stale from the disconnected Google account
  saveCachedDiary([])
  saveCachedTodos([])
}
