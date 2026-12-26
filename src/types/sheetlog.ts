export type MoodLevel = 1 | 2 | 3 | 4 | 5

export type SyncState =
  | 'synced'
  | 'local'
  | 'pending_add'
  | 'pending_update'
  | 'pending_delete'

export type DiaryRowTuple = [string, string, string, number, string, string]
export type TodoRowTuple = [string, string, string, string, string, string]

export interface DiaryEntry {
  id: string
  date: string // YYYY-MM-DD
  time: string // HH:mm
  weekday: string // 月〜日
  mood: MoodLevel
  tags: string[]
  body: string
  year: number
  rowNumber?: number
  spreadsheetId?: string
  syncState: SyncState
  originalSnapshot?: DiaryRowTuple
}

export type TodoStatus = '未完了' | '完了'
export type TodoPriority = 'Must' | 'Normal'

export interface TodoItem {
  id: string
  createdAt: string // YYYY-MM-DD HH:mm
  status: TodoStatus
  priority: TodoPriority
  dueDate: string // YYYY-MM-DD or 'なし'
  tags: string[]
  content: string
  rowNumber?: number
  syncState: SyncState
  originalSnapshot?: TodoRowTuple
}

export type HeaderSyncStatus = 'local' | 'syncing' | 'synced' | 'unsynced'

export type SyncErrorKind =
  | 'offline'
  | 'quota'
  | 'auth_expired'
  | 'permission'
  | 'network'
  | 'auth_unavailable'

export interface SyncError {
  kind: SyncErrorKind
  message: string
  detail?: string
}

export interface AuthUser {
  email: string
  name: string
  picture: string
}

export interface DriveCacheIds {
  folderId?: string
  todoFileId?: string
  diaryFiles: Record<string, string> // year string -> spreadsheetId
}

export type TabId = 'home' | 'diary' | 'todo' | 'settings'
export type ComposeMode = 'diary' | 'todo'

export interface MoodMeta {
  level: MoodLevel
  label: string
}

export const MOOD_LIST: MoodMeta[] = [
  { level: 1, label: 'つらい' },
  { level: 2, label: 'いまいち' },
  { level: 3, label: 'ふつう' },
  { level: 4, label: 'よい' },
  { level: 5, label: '最高' },
]

export function getMoodLabel(level: MoodLevel): string {
  return MOOD_LIST.find((m) => m.level === level)?.label ?? 'ふつう'
}

export const DEFAULT_TAGS = ['仕事', '日常', '学び', '健康', '買い物']
