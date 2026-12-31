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
  availableYears?: number[]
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

export function hasAuthHintCookie(): boolean {
  if (typeof document === 'undefined') return false
  return document.cookie.split(';').some((part) => part.trim() === 'logpia_auth_hint=1')
}

export class SyncApiError extends Error {
  readonly kind: SyncErrorKind
  readonly status?: number
  readonly spreadsheetUrl?: string | null
  readonly fileName?: string
  readonly tabName?: string

  constructor(
    kind: SyncErrorKind,
    message: string,
    status?: number,
    meta?: { spreadsheetUrl?: string | null; fileName?: string; tabName?: string },
  ) {
    super(message)
    this.name = 'SyncApiError'
    this.kind = kind
    this.status = status
    this.spreadsheetUrl = meta?.spreadsheetUrl
    this.fileName = meta?.fileName
    this.tabName = meta?.tabName
  }

  toSyncError(): SyncError {
    return {
      kind: this.kind,
      message: this.message,
      ...(this.spreadsheetUrl !== undefined ? { spreadsheetUrl: this.spreadsheetUrl } : {}),
      ...(this.fileName ? { fileName: this.fileName } : {}),
      ...(this.tabName ? { tabName: this.tabName } : {}),
    }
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

function mapErrorStatus(
  status: number,
  code?: string,
  serverMessage?: string,
  meta?: { spreadsheetUrl?: string | null; fileName?: string; tabName?: string },
): SyncApiError {
  if (code === 'SCHEMA_MISMATCH') {
    return new SyncApiError(
      'schema_mismatch',
      serverMessage ||
        'スプレッドシートの列構成が変更されているため同期を一時停止しました。元の列構成へ戻してください。',
      status,
      meta,
    )
  }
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
  if (code === 'unconfigured') {
    return new SyncApiError(
      'auth_unavailable',
      'ただいまGoogle連携を利用できません。記録はこの端末に残りますので、少し待ってからお試しください。',
      503,
    )
  }
  if (status === 503) {
    return new SyncApiError(
      'network',
      '一時的に接続できませんでした。記録はこの端末に保存されています。少し待ってから再試行してください。',
      503,
    )
  }
  return new SyncApiError(
    'network',
    serverMessage || `同期エラー (${status}) が発生しました。`,
    status,
  )
}

const API_FETCH_TIMEOUT_MS = 12_000

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit,
  timeoutMs = API_FETCH_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(input, { ...init, signal: controller.signal })
  } finally {
    window.clearTimeout(timer)
  }
}

export async function fetchAuthMe(): Promise<AuthMeResponse> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { authenticated: false, configured: true, user: null }
  }
  try {
    const res = await fetchWithTimeout('/api/auth/me', {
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

interface SyncErrorResponseBody {
  error?: string
  message?: string
  spreadsheetUrl?: string | null
  fileName?: string
  tabName?: string
}

export async function pullYearFromServer(
  year: number,
  includePrevYearTodos = false,
): Promise<PullYearPayload> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new SyncApiError(
      'offline',
      'オフラインです。記録は端末に保存され、オンライン復帰後に自動同期されます。',
    )
  }

  const query = new URLSearchParams({ year: String(year) })
  if (includePrevYearTodos) {
    query.set('includePrevYearTodos', '1')
  }

  let res: Response
  try {
    res = await fetchWithTimeout(`/api/sync/pull?${query.toString()}`, {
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

  const data = (await res.json().catch(() => ({}))) as PullYearPayload & SyncErrorResponseBody

  if (!res.ok) {
    throw mapErrorStatus(res.status, data.error, data.message, {
      spreadsheetUrl: data.spreadsheetUrl,
      fileName: data.fileName,
      tabName: data.tabName,
    })
  }
  return data
}

export async function pushBatchToServer(
  year: number,
  changes: SyncRecord[],
  includePrevYearTodos = false,
  lang: 'ja' | 'en' = 'ja',
): Promise<PullYearPayload> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new SyncApiError(
      'offline',
      'オフラインです。記録は端末に保存され、オンライン復帰後に自動同期されます。',
    )
  }

  let res: Response
  try {
    res = await fetchWithTimeout('/api/sync/push', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ year, changes, includePrevYearTodos, lang }),
    })
  } catch {
    throw new SyncApiError(
      'offline',
      'ネットワークに接続できません。記録は端末に保存されています。',
    )
  }

  const data = (await res.json().catch(() => ({}))) as PullYearPayload & SyncErrorResponseBody

  if (!res.ok) {
    throw mapErrorStatus(res.status, data.error, data.message, {
      spreadsheetUrl: data.spreadsheetUrl,
      fileName: data.fileName,
      tabName: data.tabName,
    })
  }
  return data
}

export function diaryToSyncRecord(entry: DiaryEntry): SyncRecord {
  const dateUnknown = Boolean(entry.dateUnknown || !entry.date)
  return {
    id: entry.id,
    type: 'diary',
    date: dateUnknown ? '' : entry.date,
    time: dateUnknown ? '' : entry.time,
    ...(dateUnknown ? { dateUnknown: true } : {}),
    body: entry.body,
    tags: entry.tags,
    mood: entry.mood ?? null,
    dueDate: null,
    priority: null,
    updatedAt: entry.updatedAt,
    syncStatus: entry.syncStatus,
    ...(entry.sheetYear !== undefined ? { sheetYear: entry.sheetYear } : {}),
    ...(entry.sheetTab ? { sheetTab: entry.sheetTab } : {}),
    ...(entry.sheetRowNumber !== undefined ? { sheetRowNumber: entry.sheetRowNumber } : {}),
    ...(entry.missingSheetId ? { missingSheetId: true } : {}),
    ...(entry.originalBody !== undefined ? { originalBody: entry.originalBody } : {}),
  }
}

export function todoToSyncRecord(item: TodoItem): SyncRecord {
  const dateUnknown = Boolean(item.dateUnknown || !item.createdAt)
  const { date, time } = dateUnknown ? { date: '', time: '' } : splitCreatedAt(item.createdAt)
  return {
    id: item.id,
    type: 'todo',
    date,
    time,
    ...(dateUnknown ? { dateUnknown: true } : {}),
    body: item.content,
    tags: item.tags,
    status: item.status,
    dueDate: item.dueDate ?? null,
    priority: item.priority ?? null,
    completedAt: item.status === '完了' ? (item.completedAt ?? null) : null,
    repeat: item.repeat ?? null,
    updatedAt: item.updatedAt,
    syncStatus: item.syncStatus,
    ...(item.sheetYear !== undefined ? { sheetYear: item.sheetYear } : {}),
    ...(item.sheetTab ? { sheetTab: item.sheetTab } : {}),
    ...(item.sheetRowNumber !== undefined ? { sheetRowNumber: item.sheetRowNumber } : {}),
    ...(item.missingSheetId ? { missingSheetId: true } : {}),
    ...(item.originalBody !== undefined ? { originalBody: item.originalBody } : {}),
  }
}

export function splitSyncRecords(records: SyncRecord[]): {
  diary: DiaryEntry[]
  todos: TodoItem[]
} {
  const diary: DiaryEntry[] = []
  const todos: TodoItem[] = []

  for (const r of records) {
    const meta = {
      ...(r.sheetYear !== undefined ? { sheetYear: r.sheetYear } : {}),
      ...(r.sheetTab ? { sheetTab: r.sheetTab } : {}),
      ...(r.sheetRowNumber !== undefined ? { sheetRowNumber: r.sheetRowNumber } : {}),
      ...(r.missingSheetId ? { missingSheetId: true } : {}),
      ...(r.originalBody !== undefined ? { originalBody: r.originalBody } : {}),
    }

    if (r.type === 'todo') {
      const dateUnknown = Boolean(r.dateUnknown || !r.date)
      const createdAt = dateUnknown ? '' : r.time ? `${r.date} ${r.time}` : r.date
      todos.push({
        id: r.id,
        type: 'todo',
        createdAt,
        ...(dateUnknown ? { dateUnknown: true } : {}),
        status: r.status === '完了' ? '完了' : '未完了',
        priority: r.priority ?? null,
        dueDate: r.dueDate ?? null,
        completedAt: r.status === '完了' ? (r.completedAt ?? null) : null,
        repeat: r.repeat ?? null,
        tags: r.tags,
        content: r.body,
        updatedAt: r.updatedAt,
        syncStatus: 'synced',
        ...meta,
      })
    } else {
      const dateUnknown = Boolean(r.dateUnknown || !r.date)
      const moodRaw = r.mood
      const mood: MoodLevel | null =
        moodRaw === 1 || moodRaw === 2 || moodRaw === 3 || moodRaw === 4 || moodRaw === 5
          ? moodRaw
          : null
      diary.push({
        id: r.id,
        type: 'diary',
        date: dateUnknown ? '' : r.date,
        time: dateUnknown ? '' : r.time,
        ...(dateUnknown ? { dateUnknown: true } : {}),
        weekday: dateUnknown ? '' : getJapaneseWeekday(r.date),
        mood,
        tags: r.tags,
        body: r.body,
        year: r.sheetYear ?? (dateUnknown ? new Date().getFullYear() : getYearFromDateString(r.date)),
        updatedAt: r.updatedAt,
        syncStatus: 'synced',
        ...meta,
      })
    }
  }

  return { diary, todos }
}
