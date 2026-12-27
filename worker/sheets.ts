import {
  DIARY_HEADERS,
  DIARY_SHEET_TITLE,
  SHEET_PROTECTION_DESCRIPTION,
  TODO_HEADERS,
  TODO_SHEET_TITLE,
  getYearFromDateString,
  isRowEmpty,
  normalizeDueDate,
  normalizePriority,
  parseOptionalDateTime,
  parseOptionalMood,
  parseTags,
  priorityToJa,
  validateTabHeader,
  type PullYearResponse,
  type SheetTabName,
  type SyncPriority,
  type SyncRecord,
} from '../shared/sync'

export type { PullYearResponse, SheetTabName, SyncPriority, SyncRecord }

const DRIVE_API = 'https://www.googleapis.com/drive/v3'
const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets'

const FOLDER_NAME = 'SheetLog'
const YEAR_FILE_RE = /^SheetLog (\d{4})$/

export interface SchemaMismatchDetails {
  fileName: string
  tabName: SheetTabName
  spreadsheetUrl: string | null
  expectedHeaders: string[]
  actualHeaders: string[]
}

export class SheetsApiError extends Error {
  readonly code: 'auth_expired' | 'quota' | 'permission' | 'network' | 'SCHEMA_MISMATCH'
  readonly status: number
  readonly details?: SchemaMismatchDetails

  constructor(
    code: 'auth_expired' | 'quota' | 'permission' | 'network' | 'SCHEMA_MISMATCH',
    message: string,
    status: number,
    details?: SchemaMismatchDetails,
  ) {
    super(message)
    this.name = 'SheetsApiError'
    this.code = code
    this.status = status
    this.details = details
  }
}

interface DriveFileMeta {
  id: string
  name: string
  trashed?: boolean
}

interface SheetInfo {
  sheetId: number
  title: string
  rowCount?: number
}

function escapeDriveQuery(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
}

function quoteSheetTitle(title: string): string {
  return `'${title.replace(/'/g, "''")}'`
}

function spreadsheetEditUrl(spreadsheetId: string): string {
  return `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`
}

function folderViewUrl(folderId: string): string {
  return `https://drive.google.com/drive/folders/${folderId}`
}

function getExpectedHeaders(tabName: SheetTabName): readonly string[] {
  return tabName === DIARY_SHEET_TITLE ? DIARY_HEADERS : TODO_HEADERS
}

function getTabReadRange(tabName: SheetTabName): string {
  const endCol = tabName === DIARY_SHEET_TITLE ? 'E' : 'G'
  return `${quoteSheetTitle(tabName)}!A1:${endCol}`
}

function getTabRowRange(tabName: SheetTabName, rowNum: number): string {
  const endCol = tabName === DIARY_SHEET_TITLE ? 'E' : 'G'
  return `${quoteSheetTitle(tabName)}!A${rowNum}:${endCol}${rowNum}`
}

function makeSchemaMismatchError(
  year: number,
  spreadsheetId: string,
  tabName: SheetTabName,
  actualHeaderRow: unknown[],
): SheetsApiError {
  const fileName = `SheetLog ${year}`
  const expectedHeaders = [...getExpectedHeaders(tabName)]
  const actualHeaders = actualHeaderRow.map((cell) => String(cell ?? '').trim())
  const message = `スプレッドシート（${fileName} / ${tabName}）の列構成が変更されているため同期を一時停止しました。データ保護のため、スプレッドシートの『ファイル → 変更履歴』から元の列構成へ戻してください。`
  return new SheetsApiError('SCHEMA_MISMATCH', message, 409, {
    fileName,
    tabName,
    spreadsheetUrl: spreadsheetEditUrl(spreadsheetId),
    expectedHeaders,
    actualHeaders,
  })
}

async function googleFetch<T>(accessToken: string, url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('Authorization', `Bearer ${accessToken}`)
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json; charset=utf-8')
  }

  let res: Response
  try {
    res = await fetch(url, { ...init, headers })
  } catch {
    throw new SheetsApiError('network', 'Googleとの通信に失敗しました。', 502)
  }

  if (!res.ok) {
    const errBody = (await res.json().catch(() => null)) as {
      error?: { message?: string; status?: string; errors?: Array<{ reason?: string }> }
    } | null
    const reason = errBody?.error?.errors?.[0]?.reason ?? errBody?.error?.status ?? ''
    const message = String(errBody?.error?.message ?? '')

    if (res.status === 401) {
      throw new SheetsApiError(
        'auth_expired',
        'Googleアカウントの認証期限が切れました。設定から再連携してください。',
        401,
      )
    }

    if (
      res.status === 403 &&
      (reason === 'storageQuotaExceeded' || message.toLowerCase().includes('quota'))
    ) {
      throw new SheetsApiError(
        'quota',
        'Googleドライブの保存容量が不足しているため保存できませんでした。',
        403,
      )
    }

    if (res.status === 403) {
      throw new SheetsApiError(
        'permission',
        'Googleドライブへのアクセス権限が不足しています。設定から再連携をお試しください。',
        403,
      )
    }

    throw new SheetsApiError('network', `Google APIエラー (${res.status})`, res.status)
  }

  if (res.status === 204) {
    return undefined as T
  }
  return (await res.json()) as T
}

async function findSheetLogFolder(accessToken: string): Promise<string | null> {
  const rootQuery = `'root' in parents and name = '${escapeDriveQuery(FOLDER_NAME)}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  const rootList = await googleFetch<{ files?: DriveFileMeta[] }>(
    accessToken,
    `${DRIVE_API}/files?q=${encodeURIComponent(rootQuery)}&fields=files(id,name)&orderBy=createdTime%20asc&pageSize=10`,
  )
  if (rootList.files?.[0]?.id) {
    return rootList.files[0].id
  }

  // Fallback for folders not directly under root
  const fallbackQuery = `name = '${escapeDriveQuery(FOLDER_NAME)}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  const fallbackList = await googleFetch<{ files?: DriveFileMeta[] }>(
    accessToken,
    `${DRIVE_API}/files?q=${encodeURIComponent(fallbackQuery)}&fields=files(id,name)&orderBy=createdTime%20asc&pageSize=10`,
  )
  return fallbackList.files?.[0]?.id ?? null
}

async function ensureSheetLogFolder(accessToken: string): Promise<string> {
  const existing = await findSheetLogFolder(accessToken)
  if (existing) return existing

  const created = await googleFetch<DriveFileMeta>(
    accessToken,
    `${DRIVE_API}/files?fields=id,name`,
    {
      method: 'POST',
      body: JSON.stringify({
        name: FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
        parents: ['root'],
      }),
    },
  )
  return created.id
}

async function listYearSpreadsheets(
  accessToken: string,
  folderId: string,
): Promise<Map<number, string>> {
  const q = `'${escapeDriveQuery(folderId)}' in parents and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`
  const list = await googleFetch<{ files?: DriveFileMeta[] }>(
    accessToken,
    `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&orderBy=createdTime%20asc&pageSize=100`,
  )

  const byYear = new Map<number, string>()
  for (const file of list.files ?? []) {
    if (!file.id || !file.name) continue
    const match = file.name.match(YEAR_FILE_RE)
    if (!match) continue
    const year = Number(match[1])
    if (Number.isInteger(year) && year >= 1970 && year <= 2999 && !byYear.has(year)) {
      byYear.set(year, file.id)
    }
  }
  return byYear
}

async function listSpreadsheetSheets(accessToken: string, spreadsheetId: string): Promise<SheetInfo[]> {
  const meta = await googleFetch<{
    sheets?: Array<{
      properties?: {
        sheetId?: number
        title?: string
        gridProperties?: { rowCount?: number }
      }
    }>
  }>(
    accessToken,
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties(sheetId,title,gridProperties.rowCount)`,
  )
  return (meta.sheets ?? [])
    .map((s) => s.properties)
    .filter(
      (p): p is { sheetId?: number; title?: string; gridProperties?: { rowCount?: number } } =>
        Boolean(p),
    )
    .map((p) => ({
      sheetId: p.sheetId ?? 0,
      title: p.title ?? '',
      rowCount: p.gridProperties?.rowCount,
    }))
}

async function writeTabHeaderRow(
  accessToken: string,
  spreadsheetId: string,
  tabName: SheetTabName,
): Promise<void> {
  const headers = [...getExpectedHeaders(tabName)]
  const rangeStr = getTabRowRange(tabName, 1)
  await googleFetch(
    accessToken,
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(rangeStr)}?valueInputOption=RAW`,
    {
      method: 'PUT',
      body: JSON.stringify({
        range: rangeStr,
        majorDimension: 'ROWS',
        values: [headers],
      }),
    },
  )
}

async function addMissingTabs(
  accessToken: string,
  spreadsheetId: string,
  existingSheets: SheetInfo[],
  neededTabs: readonly SheetTabName[],
): Promise<SheetInfo[]> {
  const sheets = [...existingSheets]
  const missingTabs = neededTabs.filter((tab) => !sheets.some((s) => s.title === tab))
  if (missingTabs.length === 0) return sheets

  const addRes = await googleFetch<{
    replies?: Array<{
      addSheet?: {
        properties?: { sheetId?: number; title?: string; gridProperties?: { rowCount?: number } }
      }
    }>
  }>(
    accessToken,
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: missingTabs.map((title) => ({
          addSheet: {
            properties: {
              title,
              gridProperties: { frozenRowCount: 1 },
            },
          },
        })),
      }),
    },
  )

  const addedSheets: SheetInfo[] = []
  const protectionRequests: Array<Record<string, unknown>> = []

  for (let i = 0; i < missingTabs.length; i += 1) {
    const props = addRes.replies?.[i]?.addSheet?.properties
    const info: SheetInfo = {
      sheetId: props?.sheetId ?? 0,
      title: props?.title ?? missingTabs[i],
      rowCount: props?.gridProperties?.rowCount ?? 1000,
    }
    addedSheets.push(info)
    sheets.push(info)
    protectionRequests.push({
      addProtectedRange: {
        protectedRange: {
          range: { sheetId: info.sheetId },
          description: SHEET_PROTECTION_DESCRIPTION,
          warningOnly: true,
        },
      },
    })
  }

  if (protectionRequests.length > 0) {
    await googleFetch(
      accessToken,
      `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      {
        method: 'POST',
        body: JSON.stringify({ requests: protectionRequests }),
      },
    )
  }

  for (const added of addedSheets) {
    if (added.title === DIARY_SHEET_TITLE || added.title === TODO_SHEET_TITLE) {
      await writeTabHeaderRow(accessToken, spreadsheetId, added.title)
    }
  }

  return sheets
}

function detectLegacyTabs(sheets: SheetInfo[]): boolean {
  const hasDiary = sheets.some((s) => s.title === DIARY_SHEET_TITLE)
  const hasTodo = sheets.some((s) => s.title === TODO_SHEET_TITLE)
  if (sheets.some((s) => s.title === 'SheetLog' || s.title === 'Diary')) {
    return true
  }
  return !hasDiary && !hasTodo && sheets.length > 0
}

async function ensureYearSpreadsheet(
  accessToken: string,
  folderId: string,
  year: number,
  knownFiles: Map<number, string>,
): Promise<{ spreadsheetId: string; sheets: SheetInfo[] }> {
  const existingId = knownFiles.get(year)
  if (existingId) {
    let existingSheets = await listSpreadsheetSheets(accessToken, existingId)
    // If a prior creation failed mid-way leaving only a completely blank Sheet1, reuse it as 日記
    if (existingSheets.length === 1 && existingSheets[0].title === 'Sheet1') {
      const sheet1Range = `${quoteSheetTitle('Sheet1')}!A1:Z2`
      const checkRes = await googleFetch<{ values?: unknown[][] }>(
        accessToken,
        `${SHEETS_API}/${encodeURIComponent(existingId)}/values/${encodeURIComponent(sheet1Range)}?valueRenderOption=FORMATTED_VALUE`,
      )
      const vals = checkRes.values ?? []
      const isBlank = vals.length === 0 || vals.every((row) => isRowEmpty(row ?? []))
      if (isBlank) {
        const s = existingSheets[0]
        await googleFetch(
          accessToken,
          `${SHEETS_API}/${encodeURIComponent(existingId)}:batchUpdate`,
          {
            method: 'POST',
            body: JSON.stringify({
              requests: [
                {
                  updateSheetProperties: {
                    properties: {
                      sheetId: s.sheetId,
                      title: DIARY_SHEET_TITLE,
                      gridProperties: { frozenRowCount: 1 },
                    },
                    fields: 'title,gridProperties.frozenRowCount',
                  },
                },
                {
                  addProtectedRange: {
                    protectedRange: {
                      range: { sheetId: s.sheetId },
                      description: SHEET_PROTECTION_DESCRIPTION,
                      warningOnly: true,
                    },
                  },
                },
              ],
            }),
          },
        )
        await writeTabHeaderRow(accessToken, existingId, DIARY_SHEET_TITLE)
        existingSheets = [{ ...s, title: DIARY_SHEET_TITLE }]
      }
    }
    // Preserve all existing non-empty tabs untouched; only add missing 日記 / ToDo tabs
    const updatedSheets = await addMissingTabs(accessToken, existingId, existingSheets, [
      DIARY_SHEET_TITLE,
      TODO_SHEET_TITLE,
    ])
    return { spreadsheetId: existingId, sheets: updatedSheets }
  }

  // Create new spreadsheet in SheetLog folder (compatible with drive.file minimal scope)
  const fileName = `SheetLog ${year}`
  const created = await googleFetch<DriveFileMeta>(
    accessToken,
    `${DRIVE_API}/files?fields=id,name`,
    {
      method: 'POST',
      body: JSON.stringify({
        name: fileName,
        mimeType: 'application/vnd.google-apps.spreadsheet',
        parents: [folderId],
      }),
    },
  )
  const spreadsheetId = created.id
  knownFiles.set(year, spreadsheetId)

  const initialSheets = await listSpreadsheetSheets(accessToken, spreadsheetId)
  const firstSheet = initialSheets[0] ?? { sheetId: 0, title: 'Sheet1', rowCount: 1000 }

  // Rename default sheet to 日記 and add ToDo tab, freeze row 1 on both, and apply warning-only protection
  const addRes = await googleFetch<{
    replies?: Array<{
      addSheet?: {
        properties?: { sheetId?: number; title?: string; gridProperties?: { rowCount?: number } }
      }
    }>
  }>(
    accessToken,
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            updateSheetProperties: {
              properties: {
                sheetId: firstSheet.sheetId,
                title: DIARY_SHEET_TITLE,
                gridProperties: { frozenRowCount: 1 },
              },
              fields: 'title,gridProperties.frozenRowCount',
            },
          },
          {
            addSheet: {
              properties: {
                title: TODO_SHEET_TITLE,
                gridProperties: { frozenRowCount: 1 },
              },
            },
          },
        ],
      }),
    },
  )

  const todoProps = addRes.replies?.[1]?.addSheet?.properties
  const diaryInfo: SheetInfo = {
    sheetId: firstSheet.sheetId,
    title: DIARY_SHEET_TITLE,
    rowCount: firstSheet.rowCount,
  }
  const todoInfo: SheetInfo = {
    sheetId: todoProps?.sheetId ?? 1,
    title: TODO_SHEET_TITLE,
    rowCount: todoProps?.gridProperties?.rowCount ?? 1000,
  }

  await googleFetch(
    accessToken,
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            addProtectedRange: {
              protectedRange: {
                range: { sheetId: diaryInfo.sheetId },
                description: SHEET_PROTECTION_DESCRIPTION,
                warningOnly: true,
              },
            },
          },
          {
            addProtectedRange: {
              protectedRange: {
                range: { sheetId: todoInfo.sheetId },
                description: SHEET_PROTECTION_DESCRIPTION,
                warningOnly: true,
              },
            },
          },
        ],
      }),
    },
  )

  await writeTabHeaderRow(accessToken, spreadsheetId, DIARY_SHEET_TITLE)
  await writeTabHeaderRow(accessToken, spreadsheetId, TODO_SHEET_TITLE)

  return { spreadsheetId, sheets: [diaryInfo, todoInfo] }
}

async function readTabValues(
  accessToken: string,
  spreadsheetId: string,
  tabName: SheetTabName,
): Promise<unknown[][]> {
  const rangeStr = getTabReadRange(tabName)
  const res = await googleFetch<{ values?: unknown[][] }>(
    accessToken,
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(rangeStr)}?valueRenderOption=FORMATTED_VALUE`,
  )
  return res.values ?? []
}

function assertTabHeaderOrThrow(
  year: number,
  spreadsheetId: string,
  tabName: SheetTabName,
  rows: unknown[][],
): void {
  if (rows.length === 0 || isRowEmpty(rows[0] ?? [])) return
  const expected = getExpectedHeaders(tabName)
  if (!validateTabHeader(rows[0] ?? [], expected)) {
    throw makeSchemaMismatchError(year, spreadsheetId, tabName, rows[0] ?? [])
  }
}

export function recordToTabRowTuple(record: SyncRecord): (string | number)[] {
  const dateTime = record.dateUnknown
    ? ''
    : record.time
      ? `${record.date} ${record.time}`
      : record.date

  if (record.type === 'todo') {
    return [
      record.id,
      dateTime,
      record.body,
      record.tags.join(','),
      record.status === '完了' ? '完了' : '未完了',
      record.dueDate ? record.dueDate : '',
      priorityToJa(record.priority),
    ]
  }

  return [
    record.id,
    dateTime,
    record.body,
    record.tags.join(','),
    record.mood !== null && record.mood !== undefined ? Number(record.mood) : '',
  ]
}

export function parseDiarySheetRows(
  rows: unknown[][],
  year: number,
  syncedAt: string,
): SyncRecord[] {
  if (rows.length <= 1) return []
  const records: SyncRecord[] = []

  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i] ?? []
    if (isRowEmpty(row)) continue
    const rowNum = i + 1
    const rawId = String(row[0] ?? '').trim()
    const missingSheetId = !rawId
    const parsedDt = parseOptionalDateTime(row[1])
    const body = String(row[2] ?? '')
    const tags = parseTags(row[3])
    const mood = parseOptionalMood(row[4])

    records.push({
      id: rawId || `row_${year}_diary_${rowNum}`,
      type: 'diary',
      date: parsedDt.date,
      time: parsedDt.time,
      ...(parsedDt.dateUnknown ? { dateUnknown: true } : {}),
      body,
      tags,
      mood,
      dueDate: null,
      priority: null,
      updatedAt: syncedAt,
      syncStatus: 'synced',
      sheetYear: year,
      sheetTab: DIARY_SHEET_TITLE,
      sheetRowNumber: rowNum,
      ...(missingSheetId ? { missingSheetId: true, originalBody: body } : {}),
    })
  }

  return records
}

export function parseTodoSheetRows(
  rows: unknown[][],
  year: number,
  syncedAt: string,
): SyncRecord[] {
  if (rows.length <= 1) return []
  const records: SyncRecord[] = []

  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i] ?? []
    if (isRowEmpty(row)) continue
    const rowNum = i + 1
    const rawId = String(row[0] ?? '').trim()
    const missingSheetId = !rawId
    const parsedDt = parseOptionalDateTime(row[1])
    const body = String(row[2] ?? '')
    const tags = parseTags(row[3])
    const rawStatus = String(row[4] ?? '').trim()
    const status = rawStatus === '完了' || rawStatus.toLowerCase() === 'done' ? '完了' : '未完了'
    const dueDate = normalizeDueDate(row[5])
    const priority = normalizePriority(row[6])

    records.push({
      id: rawId || `row_${year}_todo_${rowNum}`,
      type: 'todo',
      date: parsedDt.date,
      time: parsedDt.time,
      ...(parsedDt.dateUnknown ? { dateUnknown: true } : {}),
      body,
      tags,
      status,
      dueDate,
      priority,
      updatedAt: syncedAt,
      syncStatus: 'synced',
      sheetYear: year,
      sheetTab: TODO_SHEET_TITLE,
      sheetRowNumber: rowNum,
      ...(missingSheetId ? { missingSheetId: true, originalBody: body } : {}),
    })
  }

  return records
}

function resolveRecordYear(record: SyncRecord, fallbackYear: number): number {
  if (record.sheetYear !== undefined) return record.sheetYear
  if (!record.dateUnknown && record.date) {
    return getYearFromDateString(record.date, fallbackYear)
  }
  return fallbackYear
}

function resolveRecordTab(record: SyncRecord): SheetTabName {
  if (record.sheetTab === DIARY_SHEET_TITLE || record.sheetTab === TODO_SHEET_TITLE) {
    return record.sheetTab
  }
  return record.type === 'todo' ? TODO_SHEET_TITLE : DIARY_SHEET_TITLE
}

async function readValidatedYearTabs(
  accessToken: string,
  spreadsheetId: string,
  year: number,
  sheets: SheetInfo[],
  syncedAt: string,
): Promise<{ diaryRecords: SyncRecord[]; todoRecords: SyncRecord[] }> {
  let diaryRecords: SyncRecord[] = []
  let todoRecords: SyncRecord[] = []

  if (sheets.some((s) => s.title === DIARY_SHEET_TITLE)) {
    const rows = await readTabValues(accessToken, spreadsheetId, DIARY_SHEET_TITLE)
    assertTabHeaderOrThrow(year, spreadsheetId, DIARY_SHEET_TITLE, rows)
    diaryRecords = parseDiarySheetRows(rows, year, syncedAt)
  }

  if (sheets.some((s) => s.title === TODO_SHEET_TITLE)) {
    const rows = await readTabValues(accessToken, spreadsheetId, TODO_SHEET_TITLE)
    assertTabHeaderOrThrow(year, spreadsheetId, TODO_SHEET_TITLE, rows)
    todoRecords = parseTodoSheetRows(rows, year, syncedAt)
  }

  return { diaryRecords, todoRecords }
}

/**
 * Read-only pull: never creates Drive folders, spreadsheets, or tabs on GET.
 * Validates row-1 headers before returning records.
 */
export async function pullYear(
  accessToken: string,
  year: number,
  options?: { includePrevYearTodos?: boolean },
): Promise<PullYearResponse> {
  const syncedAt = new Date().toISOString()
  const folderId = await findSheetLogFolder(accessToken)
  if (!folderId) {
    return {
      year,
      availableYears: [],
      records: [],
      spreadsheetId: null,
      spreadsheetUrl: null,
      folderId: null,
      folderUrl: null,
      syncedAt,
    }
  }

  const yearFiles = await listYearSpreadsheets(accessToken, folderId)
  const availableYears = Array.from(yearFiles.keys()).sort((a, b) => a - b)

  const targetId = yearFiles.get(year) ?? null
  let records: SyncRecord[] = []
  let hasLegacyTabs = false
  if (targetId) {
    const sheets = await listSpreadsheetSheets(accessToken, targetId)
    hasLegacyTabs = detectLegacyTabs(sheets)
    const { diaryRecords, todoRecords } = await readValidatedYearTabs(
      accessToken,
      targetId,
      year,
      sheets,
      syncedAt,
    )
    records = [...diaryRecords, ...todoRecords]
  }

  let prevYear: number | undefined
  let prevYearIncompleteTodos: SyncRecord[] | undefined

  if (options?.includePrevYearTodos) {
    const py = year - 1
    const prevId = yearFiles.get(py)
    if (prevId) {
      const prevSheets = await listSpreadsheetSheets(accessToken, prevId)
      if (prevSheets.some((s) => s.title === TODO_SHEET_TITLE)) {
        const prevRows = await readTabValues(accessToken, prevId, TODO_SHEET_TITLE)
        assertTabHeaderOrThrow(py, prevId, TODO_SHEET_TITLE, prevRows)
        prevYear = py
        prevYearIncompleteTodos = parseTodoSheetRows(prevRows, py, syncedAt).filter(
          (t) => t.status === '未完了',
        )
      }
    }
  }

  return {
    year,
    availableYears,
    records,
    ...(prevYear !== undefined ? { prevYear, prevYearIncompleteTodos } : {}),
    ...(hasLegacyTabs ? { hasLegacyTabs: true } : {}),
    spreadsheetId: targetId,
    spreadsheetUrl: targetId ? spreadsheetEditUrl(targetId) : null,
    folderId,
    folderUrl: folderViewUrl(folderId),
    syncedAt,
  }
}

interface PreparedBucket {
  year: number
  tabName: SheetTabName
  spreadsheetId: string
  sheetInfo: SheetInfo
  rows: unknown[][]
  changes: SyncRecord[]
}

export async function pushBatchAndPull(
  accessToken: string,
  targetYear: number,
  changes: SyncRecord[],
  options?: { includePrevYearTodos?: boolean },
): Promise<PullYearResponse> {
  if (changes.length === 0) {
    return pullYear(accessToken, targetYear, options)
  }

  const folderId = await ensureSheetLogFolder(accessToken)
  const yearFiles = await listYearSpreadsheets(accessToken, folderId)

  // Group changes by (year, tabName) so conversions (diary <-> todo) delete from source tab and append to target tab
  const bucketMap = new Map<string, { year: number; tabName: SheetTabName; changes: SyncRecord[] }>()
  for (const record of changes) {
    if (!record || !record.id) continue
    const y = resolveRecordYear(record, targetYear)
    const tabName = resolveRecordTab(record)
    const key = `${y}::${tabName}`
    const bucket = bucketMap.get(key) ?? { year: y, tabName, changes: [] }
    bucket.changes.push(record)
    bucketMap.set(key, bucket)
  }

  // Phase 1: Validate ALL affected tabs' headers BEFORE performing any writes or deletes
  const preparedBuckets: PreparedBucket[] = []
  const ensuredByYear = new Map<number, { spreadsheetId: string; sheets: SheetInfo[] }>()

  for (const bucket of bucketMap.values()) {
    const hasWrites = bucket.changes.some((c) => c.syncStatus !== 'deleted')
    let ensured = ensuredByYear.get(bucket.year)

    if (!ensured) {
      if (!hasWrites) {
        // Delete-only bucket: never create missing spreadsheet or tab
        const existingId = yearFiles.get(bucket.year)
        if (!existingId) continue
        const existingSheets = await listSpreadsheetSheets(accessToken, existingId)
        ensured = { spreadsheetId: existingId, sheets: existingSheets }
        ensuredByYear.set(bucket.year, ensured)
      } else {
        ensured = await ensureYearSpreadsheet(accessToken, folderId, bucket.year, yearFiles)
        ensuredByYear.set(bucket.year, ensured)
      }
    } else if (hasWrites && !ensured.sheets.some((s) => s.title === bucket.tabName)) {
      ensured.sheets = await addMissingTabs(accessToken, ensured.spreadsheetId, ensured.sheets, [
        bucket.tabName,
      ])
    }

    const sheetInfo = ensured.sheets.find((s) => s.title === bucket.tabName)
    if (!sheetInfo) continue

    const rows = await readTabValues(accessToken, ensured.spreadsheetId, bucket.tabName)
    assertTabHeaderOrThrow(bucket.year, ensured.spreadsheetId, bucket.tabName, rows)

    preparedBuckets.push({
      year: bucket.year,
      tabName: bucket.tabName,
      spreadsheetId: ensured.spreadsheetId,
      sheetInfo,
      rows,
      changes: bucket.changes,
    })
  }

  // Phase 2: Apply pinpoint updates, row deletions (descending), and bottom appends (always RAW)
  for (const bucket of preparedBuckets) {
    const { spreadsheetId, sheetInfo, tabName, rows, changes: tabChanges } = bucket

    if (rows.length === 0 || isRowEmpty(rows[0] ?? [])) {
      await writeTabHeaderRow(accessToken, spreadsheetId, tabName)
    }

    // Build ID -> 1-based row number map (row 1 is header)
    const idToRow = new Map<string, number>()
    for (let i = 1; i < rows.length; i += 1) {
      const existingId = String(rows[i]?.[0] ?? '').trim()
      if (existingId) {
        idToRow.set(existingId, i + 1)
      }
    }

    // Deduplicate changes per ID (last write wins inside a single batch)
    const deduped = new Map<string, SyncRecord>()
    for (const c of tabChanges) {
      deduped.set(c.id, c)
    }

    const updates: Array<{ range: string; majorDimension: 'ROWS'; values: (string | number)[][] }> = []
    const appends: (string | number)[][] = []
    const deleteRowNumbers: number[] = []
    const claimedEmptyRows = new Set<number>()

    for (const record of deduped.values()) {
      let existingRow = idToRow.get(record.id)

      // Safely target manually-typed row whose A-column ID is currently empty
      // and whose body matches originalBody (prevents corrupting shifted rows after concurrent edits)
      if (
        !existingRow &&
        record.sheetRowNumber !== undefined &&
        record.sheetRowNumber >= 2 &&
        record.sheetRowNumber <= rows.length &&
        !claimedEmptyRows.has(record.sheetRowNumber)
      ) {
        const targetRow = rows[record.sheetRowNumber - 1] ?? []
        const cellA = String(targetRow[0] ?? '').trim()
        const cellC = String(targetRow[2] ?? '')
        const bodyMatches =
          record.originalBody === undefined || cellC === record.originalBody
        if (!cellA && bodyMatches) {
          existingRow = record.sheetRowNumber
          claimedEmptyRows.add(record.sheetRowNumber)
        }
      }

      if (record.syncStatus === 'deleted') {
        if (existingRow) {
          deleteRowNumbers.push(existingRow)
        }
        continue
      }

      const tuple = recordToTabRowTuple(record)
      if (existingRow) {
        updates.push({
          range: getTabRowRange(tabName, existingRow),
          majorDimension: 'ROWS',
          values: [tuple],
        })
      } else {
        appends.push(tuple)
      }
    }

    // 1. Pinpoint updates (always valueInputOption: RAW)
    if (updates.length > 0) {
      await googleFetch(
        accessToken,
        `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
        {
          method: 'POST',
          body: JSON.stringify({
            valueInputOption: 'RAW',
            data: updates,
          }),
        },
      )
    }

    // 2. Delete rows in descending order; append 1 blank row first if deleting would leave only frozen row 1
    if (deleteRowNumbers.length > 0) {
      const sortedDesc = Array.from(new Set(deleteRowNumbers)).sort((a, b) => b - a)
      const requests: Array<Record<string, unknown>> = []
      if (sheetInfo.rowCount !== undefined && sheetInfo.rowCount - sortedDesc.length <= 1) {
        requests.push({
          appendDimension: {
            sheetId: sheetInfo.sheetId,
            dimension: 'ROWS',
            length: 1,
          },
        })
      }
      for (const rowNum of sortedDesc) {
        requests.push({
          deleteDimension: {
            range: {
              sheetId: sheetInfo.sheetId,
              dimension: 'ROWS',
              startIndex: rowNum - 1,
              endIndex: rowNum,
            },
          },
        })
      }
      await googleFetch(
        accessToken,
        `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
        {
          method: 'POST',
          body: JSON.stringify({ requests }),
        },
      )
    }

    // 3. Safe appends at bottom (never overwrites other devices' rows; always RAW)
    if (appends.length > 0) {
      const endCol = tabName === DIARY_SHEET_TITLE ? 'E' : 'G'
      const appendRange = `${quoteSheetTitle(tabName)}!A:${endCol}`
      await googleFetch(
        accessToken,
        `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(appendRange)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
        {
          method: 'POST',
          body: JSON.stringify({
            majorDimension: 'ROWS',
            values: appends,
          }),
        },
      )
    }
  }

  // Final Pull (Push-then-Pull in 1 round-trip, read-only if targetYear does not exist)
  const availableYears = Array.from(yearFiles.keys()).sort((a, b) => a - b)
  const syncedAt = new Date().toISOString()
  const targetId = yearFiles.get(targetYear) ?? null
  let records: SyncRecord[] = []
  let hasLegacyTabs = false

  if (targetId) {
    const targetSheets =
      ensuredByYear.get(targetYear)?.sheets ?? (await listSpreadsheetSheets(accessToken, targetId))
    hasLegacyTabs = detectLegacyTabs(targetSheets)
    const { diaryRecords, todoRecords } = await readValidatedYearTabs(
      accessToken,
      targetId,
      targetYear,
      targetSheets,
      syncedAt,
    )
    records = [...diaryRecords, ...todoRecords]
  }

  let prevYear: number | undefined
  let prevYearIncompleteTodos: SyncRecord[] | undefined

  if (options?.includePrevYearTodos) {
    const py = targetYear - 1
    const prevId = yearFiles.get(py)
    if (prevId) {
      const prevSheets =
        ensuredByYear.get(py)?.sheets ?? (await listSpreadsheetSheets(accessToken, prevId))
      if (prevSheets.some((s) => s.title === TODO_SHEET_TITLE)) {
        const prevRows = await readTabValues(accessToken, prevId, TODO_SHEET_TITLE)
        assertTabHeaderOrThrow(py, prevId, TODO_SHEET_TITLE, prevRows)
        prevYear = py
        prevYearIncompleteTodos = parseTodoSheetRows(prevRows, py, syncedAt).filter(
          (t) => t.status === '未完了',
        )
      }
    }
  }

  return {
    year: targetYear,
    availableYears,
    records,
    ...(prevYear !== undefined ? { prevYear, prevYearIncompleteTodos } : {}),
    ...(hasLegacyTabs ? { hasLegacyTabs: true } : {}),
    spreadsheetId: targetId,
    spreadsheetUrl: targetId ? spreadsheetEditUrl(targetId) : null,
    folderId,
    folderUrl: folderViewUrl(folderId),
    syncedAt,
  }
}
