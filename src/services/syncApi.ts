import type {
  AuthUser,
  DiaryEntry,
  MoodLevel,
  SyncError,
  SyncErrorKind,
  SyncRecord,
  TodoItem,
} from '../types/sheetlog'
import { getJapaneseWeekday, getYearFromDateString, splitCreatedAt } from '../utils/date'

export interface AuthMeResponse {
  authenticated: boolean
  configured: boolean
  expired?: boolean
  user: AuthUser | null
}

export interface PullYearPayload {
  year: number
  records: SyncRecord[]
  spreadsheetId: string | null
  spreadsheetUrl: string | null
  folderId: string | null
  folderUrl: string | null
  syncedAt: string
}

export function hasAuthHintCookie(): boolean {
  if (typeof document === 'undefined') return false
  return document.cookie.split(';').some((part) => part.trim() === 'sheetlog_auth_hint=1')
}

export class SyncApiError extends Error {
  readonly kind: SyncErrorKind
  readonly status?: number

  constructor(kind: SyncErrorKind, message: string, status?: number) {
    super(message)
    this.name = 'SyncApiError'
    this.kind = kind
    this.status = status
  }

  toSyncError(): SyncError {
    return { kind: this.kind, message: this.message }
  }
}

export function classifySyncError(err: unknown): SyncError {
  if (err instanceof SyncApiError) return err.toSyncError()
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      kind: 'offline',
      message: 'オフラインです。記録は端末に保存され、オンライン復帰後に自動同期されます。',
    }
  }
  return {
    kind: 'network',
    message: '同期できませんでした。通信環境をご確認のうえ、もう一度お試しください。',
  }
}

function mapErrorStatus(status: number, code?: string, serverMessage?: string): SyncApiError {
  if (status === 401 || code === 'expired' || code === 'auth_expired' || code === 'missing') {
    return new SyncApiError(
      'auth_expired',
      serverMessage || 'Googleアカウントの認証期限が切れました。設定から再連携してください。',
      401,
    )
  }
  if (status === 413 || code === 'payload_too_large') {
    return new SyncApiError(
      'network',
      serverMessage || '送信データサイズが上限（1MB）を超えています。',
      413,
    )
  }
  if (code === 'quota') {
    return new SyncApiError(
      'quota',
      serverMessage || 'Googleドライブの空き容量が不足しているため保存できませんでした。',
      403,
    )
  }
  if (code === 'permission') {
    return new SyncApiError(
      'permission',
      serverMessage || 'Googleドライブへの権限が不足しています。設定から再連携をお試しください。',
      403,
    )
  }
  if (status === 503 || code === 'unconfigured') {
    return new SyncApiError(
      'auth_unavailable',
      'OAuth環境変数が未設定のため連携できません。',
      503,
    )
  }
  return new SyncApiError(
    'network',
    serverMessage || `同期エラー (${status}) が発生しました。`,
    status,
  )
}

export async function fetchAuthMe(): Promise<AuthMeResponse> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { authenticated: false, configured: true, user: null }
  }
  try {
    const res = await fetch('/api/auth/me', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    })
    const contentType = res.headers.get('content-type') ?? ''
    if (!contentType.includes('application/json')) {
      // Vite-only local preview without Worker
      return { authenticated: false, configured: false, user: null }
    }
    const data = (await res.json()) as Partial<AuthMeResponse>
    return {
      authenticated: Boolean(data.authenticated && data.user),
      configured: data.configured !== false,
      expired: Boolean(data.expired),
      user: data.user ?? null,
    }
  } catch {
    return { authenticated: false, configured: true, user: null }
  }
}

/**
 * Same-window redirect required for iOS Home Screen PWA session persistence.
 */
export function startGoogleLogin(): void {
  window.location.href = '/api/auth/login'
}

export async function logoutGoogleSession(): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
    })
  } catch {
    // Offline logout still clears local auth state
  }
}

export async function pullYearFromServer(year: number): Promise<PullYearPayload> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new SyncApiError(
      'offline',
      'オフラインです。記録は端末に保存され、オンライン復帰後に自動同期されます。',
    )
  }

  let res: Response
  try {
    res = await fetch(`/api/sync/pull?year=${encodeURIComponent(String(year))}`, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    })
  } catch {
    throw new SyncApiError(
      'offline',
      'ネットワークに接続できません。記録は端末に保存されています。',
    )
  }

  const data = (await res.json().catch(() => ({}))) as PullYearPayload & {
    error?: string
    message?: string
  }

  if (!res.ok) {
    throw mapErrorStatus(res.status, data.error, data.message)
  }
  return data
}

export async function pushBatchToServer(
  year: number,
  changes: SyncRecord[],
): Promise<PullYearPayload> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new SyncApiError(
      'offline',
      'オフラインです。記録は端末に保存され、オンライン復帰後に自動同期されます。',
    )
  }

  let res: Response
  try {
    res = await fetch('/api/sync/push', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ year, changes }),
    })
  } catch {
    throw new SyncApiError(
      'offline',
      'ネットワークに接続できません。記録は端末に保存されています。',
    )
  }

  const data = (await res.json().catch(() => ({}))) as PullYearPayload & {
    error?: string
    message?: string
  }

  if (!res.ok) {
    throw mapErrorStatus(res.status, data.error, data.message)
  }
  return data
}

export function diaryToSyncRecord(entry: DiaryEntry): SyncRecord {
  return {
    id: entry.id,
    type: 'diary',
    date: entry.date,
    time: entry.time,
    body: entry.body,
    tags: entry.tags,
    mood: entry.mood,
    dueDate: null,
    priority: null,
    updatedAt: entry.updatedAt,
    syncStatus: entry.syncStatus,
  }
}

export function todoToSyncRecord(item: TodoItem): SyncRecord {
  const { date, time } = splitCreatedAt(item.createdAt)
  return {
    id: item.id,
    type: 'todo',
    date,
    time,
    body: item.content,
    tags: item.tags,
    status: item.status,
    dueDate: item.dueDate ?? null,
    priority: item.priority ?? null,
    updatedAt: item.updatedAt,
    syncStatus: item.syncStatus,
  }
}

export function splitSyncRecords(records: SyncRecord[]): {
  diary: DiaryEntry[]
  todos: TodoItem[]
} {
  const diary: DiaryEntry[] = []
  const todos: TodoItem[] = []

  for (const r of records) {
    if (r.type === 'todo') {
      todos.push({
        id: r.id,
        type: 'todo',
        createdAt: `${r.date} ${r.time}`,
        status: r.status === '完了' ? '完了' : '未完了',
        priority: r.priority ?? null,
        dueDate: r.dueDate ?? null,
        tags: r.tags,
        content: r.body,
        updatedAt: r.updatedAt,
        syncStatus: 'synced',
      })
    } else {
      const moodRaw = r.mood
      const mood: MoodLevel =
        moodRaw === 1 || moodRaw === 2 || moodRaw === 3 || moodRaw === 4 || moodRaw === 5
          ? moodRaw
          : 3
      diary.push({
        id: r.id,
        type: 'diary',
        date: r.date,
        time: r.time,
        weekday: getJapaneseWeekday(r.date),
        mood,
        tags: r.tags,
        body: r.body,
        year: getYearFromDateString(r.date),
        updatedAt: r.updatedAt,
        syncStatus: 'synced',
      })
    }
  }

  return { diary, todos }
}
