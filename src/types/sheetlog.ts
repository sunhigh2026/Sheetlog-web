export type MoodLevel = 1 | 2 | 3 | 4 | 5

export type SyncStatus = 'synced' | 'pending' | 'deleted'

export type TodoStatus = '未完了' | '完了'
export type TodoPriority = 'high' | 'medium' | 'low'
export type TodoSortKey = 'due' | 'priority' | 'created'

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
  priority?: TodoPriority | null
  updatedAt: string // ISO 8601
  syncStatus: SyncStatus
}

export interface DiaryEntry {
  id: string
  type: 'diary'
  date: string // YYYY-MM-DD
  time: string // HH:mm
  weekday: string // 月〜日
  mood: MoodLevel
  tags: string[]
  body: string
  year: number
  updatedAt: string // ISO 8601
  syncStatus: SyncStatus
}

export interface TodoItem {
  id: string
  type: 'todo'
  createdAt: string // YYYY-MM-DD HH:mm
  status: TodoStatus
  priority?: TodoPriority | null
  dueDate?: string | null // YYYY-MM-DD or null
  tags: string[]
  content: string
  updatedAt: string // ISO 8601
  syncStatus: SyncStatus
}

export type HeaderSyncStatus = 'local' | 'syncing' | 'synced' | 'unsynced' | 'offline'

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

export function priorityToJa(priority?: TodoPriority | null): string {
  if (priority === 'high') return '高'
  if (priority === 'medium') return '中'
  if (priority === 'low') return '低'
  return ''
}

/**
 * Compatibility normalizer for priority values (auto-migrates legacy `must: true` / `'Must'`).
 */
export function normalizePriority(raw: unknown, legacyMust?: unknown): TodoPriority | null {
  if (legacyMust === true) return 'high'
  const s = String(raw ?? '').trim().toLowerCase()
  if (s === 'high' || s === '高' || s === 'must') return 'high'
  if (s === 'medium' || s === '中') return 'medium'
  if (s === 'low' || s === '低') return 'low'
  return null
}

export function normalizeDueDate(raw: unknown): string | null {
  const s = String(raw ?? '').trim()
  if (!s || s === 'なし' || s === '-') return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
  const slash = s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/)
  if (slash) {
    return `${slash[1]}-${slash[2].padStart(2, '0')}-${slash[3].padStart(2, '0')}`
  }
  return null
}

export const DEFAULT_TAGS = ['仕事', '日常', '学び', '健康', '買い物']
