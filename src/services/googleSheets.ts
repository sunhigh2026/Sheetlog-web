import type {
  DiaryEntry,
  DiaryRowTuple,
  DriveCacheIds,
  MoodLevel,
  SyncError,
  SyncErrorKind,
  TodoItem,
  TodoPriority,
  TodoRowTuple,
  TodoStatus,
} from '../types/sheetlog'
import { getJapaneseWeekday, getYearFromDateString } from '../utils/date'
import { AuthExpiredError, getValidTokenSession } from './authClient'
import { loadDriveCacheIds, saveDriveCacheIds } from './storage'

const DRIVE_API = 'https://www.googleapis.com/drive/v3'
const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets'

const FOLDER_NAME = 'SheetLog'
const TODO_FILE_NAME = 'SheetLog ToDo'
const DIARY_SHEET_NAME = 'Diary'
const TODO_SHEET_NAME = 'ToDo'

const DIARY_HEADERS = ['日付', '時刻', '曜日', '気分', 'タグ', '本文']
const TODO_HEADERS = ['作成日時', '状態', '優先', '期限', 'タグ', '内容']

const DIARY_FILE_PATTERN = /^SheetLog (\d{4})$/

export class SheetLogApiError extends Error {
  readonly kind: SyncErrorKind
  readonly status?: number

  constructor(kind: SyncErrorKind, message: string, status?: number) {
    super(message)
    this.name = 'SheetLogApiError'
    this.kind = kind
    this.status = status
  }

  toSyncError(): SyncError {
    return { kind: this.kind, message: this.message }
  }
}

export function classifySyncError(err: unknown): SyncError {
  if (err instanceof SheetLogApiError) {
    return err.toSyncError()
  }
  if (err instanceof AuthExpiredError) {
    return {
      kind: 'auth_expired',
      message: err.message,
    }
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      kind: 'offline',
      message: 'オフラインです。記録は端末に保存され、オンライン復帰後に同期されます。',
    }
  }
  return {
    kind: 'network',
    message: 'Googleとの通信が一時的にできませんでした。時間をおいて再同期してください。',
    detail: err instanceof Error ? err.message : undefined,
  }
}

async function googleFetch<T>(url: string, init: RequestInit = {}, retriedAuth = false): Promise<T> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new SheetLogApiError(
      'offline',
      'オフラインです。記録は端末に保存され、オンライン復帰後に同期されます。',
    )
  }

  const session = await getValidTokenSession(retriedAuth)
  if (!session) {
    throw new SheetLogApiError(
      'auth_expired',
      'Googleアカウントの認証が切れました。設定から再連携してください。',
      401,
    )
  }

  const headers = new Headers(init.headers)
  headers.set('Authorization', `Bearer ${session.accessToken}`)
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json; charset=utf-8')
  }

  let res: Response
  try {
    res = await fetch(url, { ...init, headers })
  } catch {
    throw new SheetLogApiError(
      'offline',
      'ネットワークに接続できません。通信環境をご確認のうえ再試行してください。',
    )
  }

  if (res.status === 401 && !retriedAuth) {
    return googleFetch<T>(url, init, true)
  }

  if (!res.ok) {
    const errBody = await res.json().catch(() => null)
    const reason: string | undefined =
      errBody?.error?.errors?.[0]?.reason ?? errBody?.error?.status ?? undefined

    if (res.status === 401) {
      throw new SheetLogApiError(
        'auth_expired',
        'Googleアカウントの認証期限が切れました。設定から再連携してください。',
        401,
      )
    }

    if (
      res.status === 403 &&
      (reason === 'storageQuotaExceeded' ||
        String(errBody?.error?.message ?? '').toLowerCase().includes('quota'))
    ) {
      throw new SheetLogApiError(
        'quota',
        'Googleドライブの保存容量が不足しているため書き込めませんでした。空き容量を確保してから再同期してください。',
        403,
      )
    }

    if (res.status === 403) {
      throw new SheetLogApiError(
        'permission',
        'Googleドライブへのアクセス権限が不足しています。設定から一度連携を解除し、再連携をお試しください。',
        403,
      )
    }

    throw new SheetLogApiError(
      'network',
      `Google APIの応答エラー (${res.status}) が発生しました。`,
      res.status,
    )
  }

  if (res.status === 204) {
    return undefined as T
  }
  return (await res.json()) as T
}

interface DriveFileMeta {
  id: string
  name: string
  trashed?: boolean
}

function escapeDriveQueryValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
}

async function verifyDriveFileExists(fileId: string): Promise<boolean> {
  try {
    const meta = await googleFetch<DriveFileMeta>(
      `${DRIVE_API}/files/${encodeURIComponent(fileId)}?fields=id,name,trashed`,
    )
    return Boolean(meta.id && !meta.trashed)
  } catch (err) {
    if (err instanceof SheetLogApiError && (err.status === 404 || err.status === 403)) {
      return false
    }
    throw err
  }
}

async function findFolderByName(name: string): Promise<string | null> {
  const q = `name = '${escapeDriveQueryValue(name)}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  const data = await googleFetch<{ files?: DriveFileMeta[] }>(
    `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&orderBy=createdTime%20asc&pageSize=10`,
  )
  return data.files?.[0]?.id ?? null
}

async function createFolder(name: string): Promise<string> {
  const created = await googleFetch<DriveFileMeta>(`${DRIVE_API}/files?fields=id,name`, {
    method: 'POST',
    body: JSON.stringify({
      name,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  })
  return created.id
}

export async function findSheetLogFolder(): Promise<string | null> {
  const cache = loadDriveCacheIds()
  if (cache.folderId) {
    const valid = await verifyDriveFileExists(cache.folderId)
    if (valid) return cache.folderId
    cache.folderId = undefined
    saveDriveCacheIds(cache)
  }
  const found = await findFolderByName(FOLDER_NAME)
  if (found) {
    cache.folderId = found
    saveDriveCacheIds(cache)
  }
  return found
}

export async function ensureSheetLogFolder(): Promise<string> {
  const existing = await findSheetLogFolder()
  if (existing) return existing
  const createdId = await createFolder(FOLDER_NAME)
  const cache = loadDriveCacheIds()
  cache.folderId = createdId
  saveDriveCacheIds(cache)
  return createdId
}

async function listSpreadsheetsInFolder(folderId: string): Promise<DriveFileMeta[]> {
  const q = `'${escapeDriveQueryValue(folderId)}' in parents and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`
  const data = await googleFetch<{ files?: DriveFileMeta[] }>(
    `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&orderBy=createdTime%20asc&pageSize=100`,
  )
  return data.files ?? []
}

async function createConfiguredSpreadsheet(
  folderId: string,
  fileName: string,
  sheetName: string,
  headers: string[],
): Promise<string> {
  // 1. Create Spreadsheet inside SheetLog folder via Drive API (works cleanly with drive.file scope)
  const created = await googleFetch<DriveFileMeta>(`${DRIVE_API}/files?fields=id,name`, {
    method: 'POST',
    body: JSON.stringify({
      name: fileName,
      mimeType: 'application/vnd.google-apps.spreadsheet',
      parents: [folderId],
    }),
  })
  const spreadsheetId = created.id

  // 2. Read default sheetId
  const meta = await googleFetch<{
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>
  }>(`${SHEETS_API}/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties`)
  const firstSheetId = meta.sheets?.[0]?.properties?.sheetId ?? 0

  // 3. Rename sheet, freeze header row, and add warningOnly protected range
  await googleFetch(`${SHEETS_API}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        {
          updateSheetProperties: {
            properties: {
              sheetId: firstSheetId,
              title: sheetName,
              gridProperties: {
                frozenRowCount: 1,
              },
            },
            fields: 'title,gridProperties.frozenRowCount',
          },
        },
        {
          addProtectedRange: {
            protectedRange: {
              range: {
                sheetId: firstSheetId,
              },
              description: 'SheetLogが自動管理するシートです。列構成の変更にご注意ください。',
              warningOnly: true,
            },
          },
        },
      ],
    }),
  })

  // 4. Write header row with RAW input option
  const range = encodeURIComponent(`${sheetName}!A1:F1`)
  await googleFetch(
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${range}?valueInputOption=RAW`,
    {
      method: 'PUT',
      body: JSON.stringify({
        range: `${sheetName}!A1:F1`,
        majorDimension: 'ROWS',
        values: [headers],
      }),
    },
  )

  return spreadsheetId
}

export async function ensureDiarySpreadsheet(year: number): Promise<string> {
  const yearKey = String(year)
  const cache = loadDriveCacheIds()
  const cachedId = cache.diaryFiles[yearKey]
  if (cachedId && (await verifyDriveFileExists(cachedId))) {
    return cachedId
  }

  const folderId = await ensureSheetLogFolder()
  const files = await listSpreadsheetsInFolder(folderId)
  const targetName = `SheetLog ${year}`
  const match = files.find((f) => f.name === targetName)

  const spreadsheetId =
    match?.id ??
    (await createConfiguredSpreadsheet(folderId, targetName, DIARY_SHEET_NAME, DIARY_HEADERS))

  const updated: DriveCacheIds = {
    ...loadDriveCacheIds(),
    folderId,
    diaryFiles: {
      ...loadDriveCacheIds().diaryFiles,
      [yearKey]: spreadsheetId,
    },
  }
  saveDriveCacheIds(updated)
  return spreadsheetId
}

export async function ensureTodoSpreadsheet(): Promise<string> {
  const cache = loadDriveCacheIds()
  if (cache.todoFileId && (await verifyDriveFileExists(cache.todoFileId))) {
    return cache.todoFileId
  }

  const folderId = await ensureSheetLogFolder()
  const files = await listSpreadsheetsInFolder(folderId)
  const match = files.find((f) => f.name === TODO_FILE_NAME)

  const spreadsheetId =
    match?.id ??
    (await createConfiguredSpreadsheet(folderId, TODO_FILE_NAME, TODO_SHEET_NAME, TODO_HEADERS))

  const updated: DriveCacheIds = {
    ...loadDriveCacheIds(),
    folderId,
    todoFileId: spreadsheetId,
  }
  saveDriveCacheIds(updated)
  return spreadsheetId
}

function parseTags(raw: unknown): string[] {
  if (typeof raw !== 'string' || !raw.trim()) return []
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

function parseMood(raw: unknown): MoodLevel {
  const num = Number(raw)
  if (num === 1 || num === 2 || num === 3 || num === 4 || num === 5) {
    return num
  }
  return 3
}

function parseRowNumberFromRange(updatedRange?: string): number | undefined {
  if (!updatedRange) return undefined
  // Examples: "Diary!A15:F15", "'Diary'!A2:F2"
  const match = updatedRange.match(/![A-Z]+(\d+)(?::[A-Z]+\d+)?$/i)
  if (!match) return undefined
  const row = Number(match[1])
  return Number.isFinite(row) && row >= 2 ? row : undefined
}

export function diaryToRowTuple(entry: {
  date: string
  time: string
  weekday: string
  mood: MoodLevel
  tags: string[]
  body: string
}): DiaryRowTuple {
  return [
    entry.date,
    entry.time,
    entry.weekday || getJapaneseWeekday(entry.date),
    Number(entry.mood), // Always numeric 1-5
    entry.tags.join(','),
    entry.body,
  ]
}

export function todoToRowTuple(item: {
  createdAt: string
  status: TodoStatus
  priority: TodoPriority
  dueDate: string
  tags: string[]
  content: string
}): TodoRowTuple {
  return [
    item.createdAt,
    item.status,
    item.priority,
    item.dueDate || 'なし',
    item.tags.join(','),
    item.content,
  ]
}

function tupleEquals(a: readonly (string | number)[], b: readonly (string | number)[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i += 1) {
    if (String(a[i] ?? '').trim() !== String(b[i] ?? '').trim()) return false
  }
  return true
}

function rowToDiaryEntry(
  row: unknown[],
  rowNumber: number,
  year: number,
  spreadsheetId: string,
): DiaryEntry | null {
  const date = String(row[0] ?? '').trim()
  const time = String(row[1] ?? '').trim()
  const weekday = String(row[2] ?? '').trim() || (date ? getJapaneseWeekday(date) : '')
  const mood = parseMood(row[3])
  const tagsRaw = String(row[4] ?? '').trim()
  const body = String(row[5] ?? '')

  if (!date && !body.trim()) return null

  const normalizedDate = date || `${year}-01-01`
  const normalizedTime = time || '00:00'
  const snapshot: DiaryRowTuple = [normalizedDate, normalizedTime, weekday, mood, tagsRaw, body]

  return {
    id: `remote_diary_${spreadsheetId}_${rowNumber}`,
    date: normalizedDate,
    time: normalizedTime,
    weekday,
    mood,
    tags: parseTags(tagsRaw),
    body,
    year: getYearFromDateString(normalizedDate),
    rowNumber,
    spreadsheetId,
    syncState: 'synced',
    originalSnapshot: snapshot,
  }
}

function rowToTodoItem(row: unknown[], rowNumber: number): TodoItem | null {
  const createdAt = String(row[0] ?? '').trim()
  const rawStatus = String(row[1] ?? '').trim()
  const rawPriority = String(row[2] ?? '').trim()
  const dueDate = String(row[3] ?? '').trim() || 'なし'
  const tagsRaw = String(row[4] ?? '').trim()
  const content = String(row[5] ?? '')

  if (!createdAt && !content.trim()) return null

  const status: TodoStatus = rawStatus === '完了' ? '完了' : '未完了'
  const priority: TodoPriority = rawPriority === 'Must' ? 'Must' : 'Normal'
  const snapshot: TodoRowTuple = [createdAt, status, priority, dueDate, tagsRaw, content]

  return {
    id: `remote_todo_${rowNumber}_${createdAt}`,
    createdAt,
    status,
    priority,
    dueDate,
    tags: parseTags(tagsRaw),
    content,
    rowNumber,
    syncState: 'synced',
    originalSnapshot: snapshot,
  }
}

async function readSheetRows(spreadsheetId: string, sheetName: string): Promise<unknown[][]> {
  const range = encodeURIComponent(`${sheetName}!A2:F`)
  try {
    const res = await googleFetch<{ values?: unknown[][] }>(
      `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${range}?valueRenderOption=FORMATTED_VALUE`,
    )
    return res.values ?? []
  } catch (err) {
    if (err instanceof SheetLogApiError && err.status === 400) {
      // Sheet tab may not exist yet or empty range
      return []
    }
    throw err
  }
}

export async function fetchAllRemoteData(): Promise<{
  diary: DiaryEntry[]
  todos: TodoItem[]
  driveIds: DriveCacheIds
}> {
  const folderId = await findSheetLogFolder()
  if (!folderId) {
    const emptyIds: DriveCacheIds = { diaryFiles: {} }
    saveDriveCacheIds(emptyIds)
    return { diary: [], todos: [], driveIds: emptyIds }
  }

  const files = await listSpreadsheetsInFolder(folderId)
  const diaryFiles: Record<string, string> = {}
  let todoFileId: string | undefined

  for (const file of files) {
    if (file.name === TODO_FILE_NAME) {
      todoFileId = file.id
      continue
    }
    const match = file.name.match(DIARY_FILE_PATTERN)
    if (match) {
      diaryFiles[match[1]] = file.id
    }
  }

  const driveIds: DriveCacheIds = { folderId, todoFileId, diaryFiles }
  saveDriveCacheIds(driveIds)

  const diaryPromises = Object.entries(diaryFiles).map(async ([yearStr, fileId]) => {
    const year = Number(yearStr)
    const rows = await readSheetRows(fileId, DIARY_SHEET_NAME)
    const parsed: DiaryEntry[] = []
    rows.forEach((row, idx) => {
      const item = rowToDiaryEntry(row, idx + 2, year, fileId)
      if (item) parsed.push(item)
    })
    return parsed
  })

  const todoPromise = todoFileId
    ? readSheetRows(todoFileId, TODO_SHEET_NAME).then((rows) => {
        const parsed: TodoItem[] = []
        rows.forEach((row, idx) => {
          const item = rowToTodoItem(row, idx + 2)
          if (item) parsed.push(item)
        })
        return parsed
      })
    : Promise.resolve<TodoItem[]>([])

  const [diaryGroups, todos] = await Promise.all([Promise.all(diaryPromises), todoPromise])
  const diary = diaryGroups.flat()

  return { diary, todos, driveIds }
}

/**
 * Append 1 diary row safely via values.append (never clears or overwrites sheet).
 */
export async function appendDiaryRow(entry: DiaryEntry): Promise<{
  spreadsheetId: string
  rowNumber?: number
  snapshot: DiaryRowTuple
}> {
  const year = getYearFromDateString(entry.date)
  const spreadsheetId = await ensureDiarySpreadsheet(year)
  const tuple = diaryToRowTuple(entry)
  const range = encodeURIComponent(`${DIARY_SHEET_NAME}!A:F`)

  const res = await googleFetch<{ updates?: { updatedRange?: string } }>(
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      body: JSON.stringify({
        majorDimension: 'ROWS',
        values: [tuple],
      }),
    },
  )

  return {
    spreadsheetId,
    rowNumber: parseRowNumberFromRange(res.updates?.updatedRange),
    snapshot: tuple,
  }
}

/**
 * Append 1 ToDo row safely via values.append (never clears or overwrites sheet).
 */
export async function appendTodoRow(item: TodoItem): Promise<{
  spreadsheetId: string
  rowNumber?: number
  snapshot: TodoRowTuple
}> {
  const spreadsheetId = await ensureTodoSpreadsheet()
  const tuple = todoToRowTuple(item)
  const range = encodeURIComponent(`${TODO_SHEET_NAME}!A:F`)

  const res = await googleFetch<{ updates?: { updatedRange?: string } }>(
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      body: JSON.stringify({
        majorDimension: 'ROWS',
        values: [tuple],
      }),
    },
  )

  return {
    spreadsheetId,
    rowNumber: parseRowNumberFromRange(res.updates?.updatedRange),
    snapshot: tuple,
  }
}

async function resolveVerifiedRowNumber(
  spreadsheetId: string,
  sheetName: string,
  expectedRowNumber: number | undefined,
  expectedSnapshot: readonly (string | number)[] | undefined,
): Promise<number | null> {
  const rows = await readSheetRows(spreadsheetId, sheetName)

  if (expectedRowNumber && expectedRowNumber >= 2) {
    const idx = expectedRowNumber - 2
    const candidate = rows[idx]
    if (candidate) {
      if (!expectedSnapshot) return expectedRowNumber
      const normalized = [
        String(candidate[0] ?? ''),
        String(candidate[1] ?? ''),
        String(candidate[2] ?? ''),
        String(candidate[3] ?? ''),
        String(candidate[4] ?? ''),
        String(candidate[5] ?? ''),
      ]
      if (tupleEquals(normalized, expectedSnapshot)) {
        return expectedRowNumber
      }
    }
  }

  if (expectedSnapshot) {
    for (let i = 0; i < rows.length; i += 1) {
      const candidate = rows[i]
      const normalized = [
        String(candidate[0] ?? ''),
        String(candidate[1] ?? ''),
        String(candidate[2] ?? ''),
        String(candidate[3] ?? ''),
        String(candidate[4] ?? ''),
        String(candidate[5] ?? ''),
      ]
      if (tupleEquals(normalized, expectedSnapshot)) {
        return i + 2
      }
    }
  }

  return null
}

async function getSheetIdByName(spreadsheetId: string, sheetName: string): Promise<number> {
  const meta = await googleFetch<{
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>
  }>(`${SHEETS_API}/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties`)
  const found = meta.sheets?.find((s) => s.properties?.title === sheetName)
  return found?.properties?.sheetId ?? meta.sheets?.[0]?.properties?.sheetId ?? 0
}

async function deleteSingleRow(
  spreadsheetId: string,
  sheetName: string,
  rowNumber: number,
): Promise<void> {
  const sheetId = await getSheetIdByName(spreadsheetId, sheetName)
  await googleFetch(`${SHEETS_API}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId,
              dimension: 'ROWS',
              startIndex: rowNumber - 1,
              endIndex: rowNumber,
            },
          },
        },
      ],
    }),
  })
}

/**
 * Update ONLY the target row in Diary sheet via values.update.
 * If the entry's year changed, safely appends to the new year's sheet before deleting the old row.
 */
export async function updateDiaryRow(entry: DiaryEntry): Promise<{
  spreadsheetId: string
  rowNumber?: number
  snapshot: DiaryRowTuple
}> {
  const newYear = getYearFromDateString(entry.date)
  const oldYear = entry.originalSnapshot
    ? getYearFromDateString(entry.originalSnapshot[0])
    : entry.year

  const tuple = diaryToRowTuple(entry)

  if (oldYear !== newYear) {
    const appended = await appendDiaryRow(entry)
    if (entry.spreadsheetId) {
      const oldRow = await resolveVerifiedRowNumber(
        entry.spreadsheetId,
        DIARY_SHEET_NAME,
        entry.rowNumber,
        entry.originalSnapshot,
      )
      if (oldRow) {
        await deleteSingleRow(entry.spreadsheetId, DIARY_SHEET_NAME, oldRow)
      }
    }
    return appended
  }

  const spreadsheetId = entry.spreadsheetId ?? (await ensureDiarySpreadsheet(newYear))
  const verifiedRow = await resolveVerifiedRowNumber(
    spreadsheetId,
    DIARY_SHEET_NAME,
    entry.rowNumber,
    entry.originalSnapshot,
  )

  if (!verifiedRow) {
    // Fallback: if row was deleted on another device, safely append rather than overwriting another row
    return appendDiaryRow(entry)
  }

  const rangeStr = `${DIARY_SHEET_NAME}!A${verifiedRow}:F${verifiedRow}`
  await googleFetch(
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(rangeStr)}?valueInputOption=RAW`,
    {
      method: 'PUT',
      body: JSON.stringify({
        range: rangeStr,
        majorDimension: 'ROWS',
        values: [tuple],
      }),
    },
  )

  return {
    spreadsheetId,
    rowNumber: verifiedRow,
    snapshot: tuple,
  }
}

export async function deleteDiaryRow(entry: DiaryEntry): Promise<void> {
  const year = entry.originalSnapshot
    ? getYearFromDateString(entry.originalSnapshot[0])
    : entry.year
  const spreadsheetId = entry.spreadsheetId ?? loadDriveCacheIds().diaryFiles[String(year)]
  if (!spreadsheetId) return

  const verifiedRow = await resolveVerifiedRowNumber(
    spreadsheetId,
    DIARY_SHEET_NAME,
    entry.rowNumber,
    entry.originalSnapshot,
  )
  if (!verifiedRow) return

  await deleteSingleRow(spreadsheetId, DIARY_SHEET_NAME, verifiedRow)
}

/**
 * Update ONLY the target row in ToDo sheet via values.update (safe for multi-device toggling/editing).
 */
export async function updateTodoRow(item: TodoItem): Promise<{
  spreadsheetId: string
  rowNumber?: number
  snapshot: TodoRowTuple
}> {
  const spreadsheetId = await ensureTodoSpreadsheet()
  const tuple = todoToRowTuple(item)

  const verifiedRow = await resolveVerifiedRowNumber(
    spreadsheetId,
    TODO_SHEET_NAME,
    item.rowNumber,
    item.originalSnapshot,
  )

  if (!verifiedRow) {
    return appendTodoRow(item)
  }

  const rangeStr = `${TODO_SHEET_NAME}!A${verifiedRow}:F${verifiedRow}`
  await googleFetch(
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(rangeStr)}?valueInputOption=RAW`,
    {
      method: 'PUT',
      body: JSON.stringify({
        range: rangeStr,
        majorDimension: 'ROWS',
        values: [tuple],
      }),
    },
  )

  return {
    spreadsheetId,
    rowNumber: verifiedRow,
    snapshot: tuple,
  }
}

export async function deleteTodoRow(item: TodoItem): Promise<void> {
  const spreadsheetId = loadDriveCacheIds().todoFileId
  if (!spreadsheetId) return

  const verifiedRow = await resolveVerifiedRowNumber(
    spreadsheetId,
    TODO_SHEET_NAME,
    item.rowNumber,
    item.originalSnapshot,
  )
  if (!verifiedRow) return

  await deleteSingleRow(spreadsheetId, TODO_SHEET_NAME, verifiedRow)
}
