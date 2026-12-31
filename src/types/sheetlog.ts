import {
  DIARY_SHEET_TITLE,
  TODO_SHEET_TITLE,
  normalizeCompletedAt,
  normalizeDueDate,
  normalizePriority,
  normalizeRepeat,
  priorityToJa,
  type MoodLevel,
  type SheetTabName,
  type SyncPriority,
  type SyncRecord,
  type SyncStatus,
  type TodoRepeat,
  type TodoStatus,
} from '../../shared/sync'

export type { MoodLevel, SheetTabName, SyncRecord, SyncStatus, TodoRepeat, TodoStatus }
export {
  DIARY_SHEET_TITLE,
  TODO_SHEET_TITLE,
  normalizeCompletedAt,
  normalizeDueDate,
  normalizePriority,
  normalizeRepeat,
  priorityToJa,
}

export type TodoPriority = SyncPriority
export type TodoSortKey = 'due' | 'priority' | 'created'

export interface DiaryEntry {
  id: string
  type: 'diary'
  date: string // YYYY-MM-DD, or '' when dateUnknown is true
  time: string // HH:mm, or '' when omitted / dateUnknown
  dateUnknown?: boolean
  weekday: string // 月〜日, or '' when dateUnknown is true
  mood: MoodLevel | null
  tags: string[]
  body: string
  year: number
  updatedAt: string // ISO 8601
  syncStatus: SyncStatus
  sheetYear?: number
  sheetTab?: SheetTabName
  sheetRowNumber?: number
  missingSheetId?: boolean
  originalBody?: string
}

export interface TodoItem {
  id: string
  type: 'todo'
  createdAt: string // YYYY-MM-DD HH:mm, YYYY-MM-DD, or '' when dateUnknown is true
  dateUnknown?: boolean
  status: TodoStatus
  priority?: TodoPriority | null
  dueDate?: string | null // YYYY-MM-DD or null
  completedAt?: string | null // YYYY-MM-DD HH:mm or null
  repeat?: TodoRepeat | null
  tags: string[]
  content: string
  updatedAt: string // ISO 8601
  syncStatus: SyncStatus
  sheetYear?: number
  sheetTab?: SheetTabName
  sheetRowNumber?: number
  missingSheetId?: boolean
  originalBody?: string
}

export type HeaderSyncStatus = 'local' | 'syncing' | 'synced' | 'unsynced' | 'offline'

export type SyncErrorKind =
  | 'offline'
  | 'quota'
  | 'auth_expired'
  | 'permission'
  | 'network'
  | 'auth_unavailable'
  | 'schema_mismatch'

export interface SyncError {
  kind: SyncErrorKind
  message: string
  detail?: string
  spreadsheetUrl?: string | null
  fileName?: string
  tabName?: string
  year?: number
}

export interface AuthUser {
  email: string
  name: string
  picture: string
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

export function getMoodLabel(level: MoodLevel | null | undefined): string {
  if (level === null || level === undefined) return ''
  return MOOD_LIST.find((m) => m.level === level)?.label ?? ''
}

export interface PriorityMeta {
  value: TodoPriority
  label: string
  color: string
  softBg: string
  borderColor: string
}

export const PRIORITY_OPTIONS: PriorityMeta[] = [
  {
    value: 'high',
    label: '高',
    color: '#B85D4B',
    softBg: '#FBF1EE',
    borderColor: '#E7CEC7',
  },
  {
    value: 'medium',
    label: '中',
    color: '#C49245',
    softBg: '#FAF5EB',
    borderColor: '#E8DAC2',
  },
  {
    value: 'low',
    label: '低',
    color: '#7A9482',
    softBg: '#F1F5F2',
    borderColor: '#D1DDD5',
  },
]

export function getPriorityMeta(priority?: TodoPriority | null): PriorityMeta | null {
  if (!priority) return null
  return PRIORITY_OPTIONS.find((p) => p.value === priority) ?? null
}

export const DEFAULT_TAGS = ['仕事', '日常', '学び', '健康', '買い物']
