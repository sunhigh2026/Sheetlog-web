import {
  DIARY_COL,
  DIARY_HEADERS,
  DIARY_SHEET_TITLE,
  SHEET_PROTECTION_DESCRIPTION,
  TODO_COL,
  TODO_HEADERS,
  TODO_SHEET_TITLE,
  buildHeaderIndex,
  diaryFromRow,
  getCellByHeader,
  getExpectedHeaders,
  getTabEndColumnLetter,
  getYearFromDateString,
  isRowEmpty,
  recordToRow,
  todoFromRow,
  validateTabHeader,
  type PullYearResponse,
  type SheetTabName,
  type SyncPriority,
  type SyncRecord,
} from '../shared/sync'

export type { PullYearResponse, SheetTabName, SyncPriority, SyncRecord }

const DRIVE_API = 'https://www.googleapis.com/drive/v3'
const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets'

const FOLDER_NAME = 'Logpia'
const TODO_FILE_NAME = 'Logpia ToDo'
const YEAR_FILE_RE = /^Logpia (\d{4})$/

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

interface FolderSpreadsheets {
  byYear: Map<number, string>
  todoFileId: string | null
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

function getTabReadRange(tabName: SheetTabName): string {
  const endCol = getTabEndColumnLetter(tabName)
  return `${quoteSheetTitle(tabName)}!A1:${endCol}`
}

function getTabRowRange(tabName: SheetTabName, rowNum: number): string {
  const endCol = getTabEndColumnLetter(tabName)
  return `${quoteSheetTitle(tabName)}!A${rowNum}:${endCol}${rowNum}`
}

function getTabRowsRange(tabName: SheetTabName, startRow: number, endRow: number): string {
  const endCol = getTabEndColumnLetter(tabName)
  return `${quoteSheetTitle(tabName)}!A${startRow}:${endCol}${endRow}`
}

/**
 * Build Google Sheets batchUpdate formatting requests applied when a sheet tab is newly created:
 * - Hide column A (ID) visually while keeping it intact for sync
 * - Optimize column widths (datetime 155px, body 420px, metadata 100-140px)
 * - Style header row 1 (bold, #EAF4EE background, #1F2421 text, #CFE0D5 bottom border)
 * - Enable text wrapping on body column (C)
 */
function buildTabFormattingRequests(
  sheetId: number,
  tabName: SheetTabName,
): Array<Record<string, unknown>> {
  const isDiary = tabName === DIARY_SHEET_TITLE
  const colCount = isDiary ? DIARY_HEADERS.length : TODO_HEADERS.length
  const colWidths = isDiary
    ? [100, 155, 420, 140, 100] // A(hidden), B(日時), C(本文), D(タグ), E(気分)
    : [100, 155, 420, 140, 100, 120, 100] // A(hidden), B(作成日時), C(本文), D(タグ), E(状態), F(期限), G(優先度)

  const requests: Array<Record<string, unknown>> = [
    // Hide A column (ID)
    {
      updateDimensionProperties: {
        range: {
          sheetId,
          dimension: 'COLUMNS',
          startIndex: 0,
          endIndex: 1,
        },
        properties: {
          hiddenByUser: true,
        },
        fields: 'hiddenByUser',
      },
    },
    // Set comfortable column widths for B..end
    ...colWidths.slice(1).map((pixelSize, idx) => ({
      updateDimensionProperties: {
        range: {
          sheetId,
          dimension: 'COLUMNS',
          startIndex: idx + 1,
          endIndex: idx + 2,
        },
        properties: { pixelSize },
        fields: 'pixelSize',
      },
    })),
    // Header row styling: bold, #EAF4EE bg, #1F2421 fg, bottom border #CFE0D5
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: 0,
          endRowIndex: 1,
          startColumnIndex: 0,
          endColumnIndex: colCount,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.9176, green: 0.9569, blue: 0.9333 }, // #EAF4EE
            verticalAlignment: 'MIDDLE',
            textFormat: {
              bold: true,
              foregroundColor: { red: 0.1216, green: 0.1412, blue: 0.1294 }, // #1F2421
            },
            borders: {
              bottom: {
                style: 'SOLID',
                width: 1,
                color: { red: 0.8118, green: 0.8784, blue: 0.8353 }, // #CFE0D5
              },
            },
          },
        },
        fields:
          'userEnteredFormat(backgroundColor,verticalAlignment,textFormat.bold,textFormat.foregroundColor,borders.bottom)',
      },
    },
    // Body column (C): wrap long text nicely
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: 1,
          startColumnIndex: 2,
          endColumnIndex: 3,
        },
        cell: {
          userEnteredFormat: {
            wrapStrategy: 'WRAP',
            verticalAlignment: 'TOP',
          },
        },
        fields: 'userEnteredFormat(wrapStrategy,verticalAlignment)',
      },
    },
    // Warning-only protection to prevent accidental column deletion/reordering
    {
      addProtectedRange: {
        protectedRange: {
          range: { sheetId },
          description: SHEET_PROTECTION_DESCRIPTION,
          warningOnly: true,
        },
      },
    },
  ]

  return requests
}

function makeSchemaMismatchError(
  fileName: string,
  spreadsheetId: string,
  tabName: SheetTabName,
  actualHeaderRow: unknown[],
): SheetsApiError {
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

async function findLogpiaFolder(accessToken: string): Promise<string | null> {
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

async function ensureLogpiaFolder(accessToken: string): Promise<string> {
  const existing = await findLogpiaFolder(accessToken)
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

async function listFolderSpreadsheets(
  accessToken: string,
  folderId: string,
): Promise<FolderSpreadsheets> {
  const q = `'${escapeDriveQuery(folderId)}' in parents and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`
  const list = await googleFetch<{ files?: DriveFileMeta[] }>(
    accessToken,
    `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&orderBy=createdTime%20asc&pageSize=100`,
  )

  const byYear = new Map<number, string>()
  let todoFileId: string | null = null

  for (const file of list.files ?? []) {
    if (!file.id || !file.name) continue
    if (file.name === TODO_FILE_NAME && !todoFileId) {
      todoFileId = file.id
      continue
    }
    const match = file.name.match(YEAR_FILE_RE)
    if (!match) continue
    const year = Number(match[1])
    if (Number.isInteger(year) && year >= 1970 && year <= 2999 && !byYear.has(year)) {
      byYear.set(year, file.id)
    }
  }
  return { byYear, todoFileId }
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
  const formatRequests: Array<Record<string, unknown>> = []

  for (let i = 0; i < missingTabs.length; i += 1) {
    const props = addRes.replies?.[i]?.addSheet?.properties
    const info: SheetInfo = {
      sheetId: props?.sheetId ?? 0,
      title: props?.title ?? missingTabs[i],
      rowCount: props?.gridProperties?.rowCount ?? 1000,
    }
    addedSheets.push(info)
    sheets.push(info)
    if (info.title === DIARY_SHEET_TITLE || info.title === TODO_SHEET_TITLE) {
      formatRequests.push(...buildTabFormattingRequests(info.sheetId, info.title))
    }
  }

  if (formatRequests.length > 0) {
    await googleFetch(
      accessToken,
      `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      {
        method: 'POST',
        body: JSON.stringify({ requests: formatRequests }),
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

async function initializeBlankSheet1As(
  accessToken: string,
  spreadsheetId: string,
  firstSheet: SheetInfo,
  tabName: SheetTabName,
): Promise<SheetInfo> {
  await googleFetch(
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
                title: tabName,
                gridProperties: { frozenRowCount: 1 },
              },
              fields: 'title,gridProperties.frozenRowCount',
            },
          },
          ...buildTabFormattingRequests(firstSheet.sheetId, tabName),
        ],
      }),
    },
  )
  await writeTabHeaderRow(accessToken, spreadsheetId, tabName)
  return { ...firstSheet, title: tabName }
}

async function ensureSingleTabSpreadsheet(
  accessToken: string,
  folderId: string,
  fileName: string,
  tabName: SheetTabName,
  existingId: string | null,
): Promise<{ spreadsheetId: string; sheets: SheetInfo[]; createdNew: boolean }> {
  if (existingId) {
    let existingSheets = await listSpreadsheetSheets(accessToken, existingId)
    // If a prior creation failed mid-way leaving only a completely blank Sheet1, reuse it
    if (existingSheets.length === 1 && existingSheets[0].title === 'Sheet1') {
      const sheet1Range = `${quoteSheetTitle('Sheet1')}!A1:Z2`
      const checkRes = await googleFetch<{ values?: unknown[][] }>(
        accessToken,
        `${SHEETS_API}/${encodeURIComponent(existingId)}/values/${encodeURIComponent(sheet1Range)}?valueRenderOption=FORMATTED_VALUE`,
      )
      const vals = checkRes.values ?? []
      const isBlank = vals.length === 0 || vals.every((row) => isRowEmpty(row ?? []))
      if (isBlank) {
        const renamed = await initializeBlankSheet1As(
          accessToken,
          existingId,
          existingSheets[0],
          tabName,
        )
        existingSheets = [renamed]
      }
    }
    const updatedSheets = await addMissingTabs(accessToken, existingId, existingSheets, [tabName])
    return { spreadsheetId: existingId, sheets: updatedSheets, createdNew: false }
  }

  // Create new spreadsheet in Logpia folder (compatible with drive.file minimal scope)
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

  const initialSheets = await listSpreadsheetSheets(accessToken, spreadsheetId)
  const firstSheet = initialSheets[0] ?? { sheetId: 0, title: 'Sheet1', rowCount: 1000 }
  const configured = await initializeBlankSheet1As(accessToken, spreadsheetId, firstSheet, tabName)

  return { spreadsheetId, sheets: [configured], createdNew: true }
}

async function ensureYearSpreadsheet(
  accessToken: string,
  folderId: string,
  year: number,
  folderFiles: FolderSpreadsheets,
): Promise<{ spreadsheetId: string; sheets: SheetInfo[]; createdNew: boolean }> {
  const existingId = folderFiles.byYear.get(year) ?? null
  const result = await ensureSingleTabSpreadsheet(
    accessToken,
    folderId,
    `Logpia ${year}`,
    DIARY_SHEET_TITLE,
    existingId,
  )
  folderFiles.byYear.set(year, result.spreadsheetId)
  return {
    spreadsheetId: result.spreadsheetId,
    sheets: result.sheets,
    createdNew: result.createdNew,
  }
}

/**
 * Write new rows explicitly anchored at column A (`A${startRow}:${endCol}${endRow}`)
 * with `valueInputOption=RAW`. Avoids Google Sheets `values:append` auto-table detection,
 * which can shift rows 1 column right (into column B) when column A (ID) is hidden or empty.
 *
 * - When `reserveInsert` is true and `safeStartRow <= rowCount`, inserts blank rows via
 *   `insertDimension` first so concurrent writes from another device shift down instead of
 *   being silently overwritten. Uses `inheritFromBefore: safeStartRow > 2` so header row 1
 *   formatting is never copied into data rows.
 * - When `endRow > rowCount`, expands the sheet via `appendDimension` first to prevent
 *   Google Sheets API `exceeds grid limits` (HTTP 400).
 */
async function appendRowsRaw(
  accessToken: string,
  spreadsheetId: string,
  tabName: SheetTabName,
  rows: (string | number)[][],
  startRow: number,
  sheetInfo?: SheetInfo,
  reserveInsert = false,
): Promise<void> {
  if (rows.length === 0) return
  const safeStartRow = Math.max(2, startRow)
  const endRow = safeStartRow + rows.length - 1

  if (sheetInfo) {
    if (
      reserveInsert &&
      (sheetInfo.rowCount === undefined || safeStartRow <= sheetInfo.rowCount)
    ) {
      await googleFetch(
        accessToken,
        `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
        {
          method: 'POST',
          body: JSON.stringify({
            requests: [
              {
                insertDimension: {
                  range: {
                    sheetId: sheetInfo.sheetId,
                    dimension: 'ROWS',
                    startIndex: safeStartRow - 1,
                    endIndex: safeStartRow - 1 + rows.length,
                  },
                  inheritFromBefore: safeStartRow > 2,
                },
              },
            ],
          }),
        },
      )
      if (sheetInfo.rowCount !== undefined) {
        sheetInfo.rowCount += rows.length
      }
    } else if (sheetInfo.rowCount !== undefined && endRow > sheetInfo.rowCount) {
      const extraRows = Math.max(endRow - sheetInfo.rowCount, 100)
      await googleFetch(
        accessToken,
        `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
        {
          method: 'POST',
          body: JSON.stringify({
            requests: [
              {
                appendDimension: {
                  sheetId: sheetInfo.sheetId,
                  dimension: 'ROWS',
                  length: extraRows,
                },
              },
            ],
          }),
        },
      )
      sheetInfo.rowCount += extraRows
    }
  }

  const targetRange = getTabRowsRange(tabName, safeStartRow, endRow)
  await googleFetch(
    accessToken,
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(targetRange)}?valueInputOption=RAW`,
    {
      method: 'PUT',
      body: JSON.stringify({
        range: targetRange,
        majorDimension: 'ROWS',
        values: rows,
      }),
    },
  )
}

/**
 * Ensure the shared `Logpia ToDo` spreadsheet exists.
 * On first creation ONLY, copy any existing ToDo tab rows from `Logpia ${currentYear}`
 * while deduplicating by non-empty ID so legacy users migrate seamlessly.
 */
async function ensureTodoSpreadsheet(
  accessToken: string,
  folderId: string,
  currentYear: number,
  folderFiles: FolderSpreadsheets,
): Promise<{ spreadsheetId: string; sheets: SheetInfo[]; createdNew: boolean }> {
  const result = await ensureSingleTabSpreadsheet(
    accessToken,
    folderId,
    TODO_FILE_NAME,
    TODO_SHEET_TITLE,
    folderFiles.todoFileId,
  )
  folderFiles.todoFileId = result.spreadsheetId

  if (result.createdNew) {
    const legacyYearId = folderFiles.byYear.get(currentYear)
    if (legacyYearId) {
      const legacySheets = await listSpreadsheetSheets(accessToken, legacyYearId)
      if (legacySheets.some((s) => s.title === TODO_SHEET_TITLE)) {
        const legacyRows = await readTabValues(accessToken, legacyYearId, TODO_SHEET_TITLE)
        if (
          legacyRows.length > 1 &&
          validateTabHeader(legacyRows[0] ?? [], TODO_HEADERS)
        ) {
          const headerIndex = buildHeaderIndex(legacyRows[0] ?? [], TODO_HEADERS)
          const seenIds = new Set<string>()
          const rowsToCopy: (string | number)[][] = []
          for (let i = 1; i < legacyRows.length; i += 1) {
            const row = legacyRows[i] ?? []
            if (isRowEmpty(row)) continue
            const id = String(getCellByHeader(row, headerIndex, 'ID', TODO_COL.ID) ?? '').trim()
            if (id) {
              if (seenIds.has(id)) continue
              seenIds.add(id)
            }
            const tuple = new Array<string | number>(TODO_HEADERS.length).fill('')
            tuple[TODO_COL.ID] = id
            tuple[TODO_COL.CREATED_AT] = String(
              getCellByHeader(row, headerIndex, '作成日時', TODO_COL.CREATED_AT) ?? '',
            )
            tuple[TODO_COL.BODY] = String(
              getCellByHeader(row, headerIndex, '本文', TODO_COL.BODY) ?? '',
            )
            tuple[TODO_COL.TAGS] = String(
              getCellByHeader(row, headerIndex, 'タグ', TODO_COL.TAGS) ?? '',
            )
            tuple[TODO_COL.STATUS] = String(
              getCellByHeader(row, headerIndex, '状態', TODO_COL.STATUS) ?? '',
            )
            tuple[TODO_COL.DUE_DATE] = String(
              getCellByHeader(row, headerIndex, '期限', TODO_COL.DUE_DATE) ?? '',
            )
            tuple[TODO_COL.PRIORITY] = String(
              getCellByHeader(row, headerIndex, '優先度', TODO_COL.PRIORITY) ?? '',
            )
            rowsToCopy.push(tuple)
          }
          const todoSheetInfo = result.sheets.find((s) => s.title === TODO_SHEET_TITLE)
          await appendRowsRaw(
            accessToken,
            result.spreadsheetId,
            TODO_SHEET_TITLE,
            rowsToCopy,
            2,
            todoSheetInfo,
            false,
          )
        }
      }
    }
  }

  return {
    spreadsheetId: result.spreadsheetId,
    sheets: result.sheets,
    createdNew: result.createdNew,
  }
}

function detectLegacyTabs(sheets: SheetInfo[]): boolean {
  const hasDiary = sheets.some((s) => s.title === DIARY_SHEET_TITLE)
  if (sheets.some((s) => s.title === 'SheetLog' || s.title === 'Diary')) {
    return true
  }
  return !hasDiary && sheets.length > 0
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
  fileName: string,
  spreadsheetId: string,
  tabName: SheetTabName,
  rows: unknown[][],
): void {
  if (rows.length === 0 || isRowEmpty(rows[0] ?? [])) return
  const expected = getExpectedHeaders(tabName)
  if (!validateTabHeader(rows[0] ?? [], expected)) {
    throw makeSchemaMismatchError(fileName, spreadsheetId, tabName, rows[0] ?? [])
  }
}

export function recordToTabRowTuple(record: SyncRecord): (string | number)[] {
  return recordToRow(record)
}

export function parseDiarySheetRows(
  rows: unknown[][],
  year: number,
  syncedAt: string,
): SyncRecord[] {
  if (rows.length <= 1) return []
  const headerIndex = buildHeaderIndex(rows[0] ?? [], DIARY_HEADERS)
  const records: SyncRecord[] = []

  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i] ?? []
    if (isRowEmpty(row)) continue
    records.push(diaryFromRow(row, headerIndex, year, i + 1, syncedAt))
  }

  return records
}

export function parseTodoSheetRows(
  rows: unknown[][],
  year: number,
  syncedAt: string,
): SyncRecord[] {
  if (rows.length <= 1) return []
  const headerIndex = buildHeaderIndex(rows[0] ?? [], TODO_HEADERS)
  const records: SyncRecord[] = []

  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i] ?? []
    if (isRowEmpty(row)) continue
    records.push(todoFromRow(row, headerIndex, year, i + 1, syncedAt))
  }

  return records
}

function resolveDiaryYear(record: SyncRecord, fallbackYear: number): number {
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

async function readPullResult(
  accessToken: string,
  folderId: string,
  folderFiles: FolderSpreadsheets,
  year: number,
  syncedAt: string,
  options?: {
    includePrevYearTodos?: boolean
    ensuredDiarySheets?: SheetInfo[]
    ensuredTodoSheets?: SheetInfo[]
    createdNewSpreadsheet?: boolean
  },
): Promise<PullYearResponse> {
  const availableYears = Array.from(folderFiles.byYear.keys()).sort((a, b) => a - b)
  const targetId = folderFiles.byYear.get(year) ?? null
  const todoFileId = folderFiles.todoFileId

  let diaryRecords: SyncRecord[] = []
  let todoRecords: SyncRecord[] = []
  let hasLegacyTabs = false
  let prevYear: number | undefined
  let prevYearIncompleteTodos: SyncRecord[] | undefined

  if (targetId) {
    const sheets =
      options?.ensuredDiarySheets ?? (await listSpreadsheetSheets(accessToken, targetId))
    hasLegacyTabs = detectLegacyTabs(sheets)
    if (sheets.some((s) => s.title === DIARY_SHEET_TITLE)) {
      const rows = await readTabValues(accessToken, targetId, DIARY_SHEET_TITLE)
      assertTabHeaderOrThrow(`Logpia ${year}`, targetId, DIARY_SHEET_TITLE, rows)
      diaryRecords = parseDiarySheetRows(rows, year, syncedAt)
    }

    // Legacy fallback: only read ToDo tab from Logpia YYYY when `Logpia ToDo` does not exist yet
    if (!todoFileId && sheets.some((s) => s.title === TODO_SHEET_TITLE)) {
      const rows = await readTabValues(accessToken, targetId, TODO_SHEET_TITLE)
      assertTabHeaderOrThrow(`Logpia ${year}`, targetId, TODO_SHEET_TITLE, rows)
      todoRecords = parseTodoSheetRows(rows, year, syncedAt)
    }
  }

  // Primary Method B ToDo source: single cross-year `Logpia ToDo` spreadsheet
  if (todoFileId) {
    const todoSheets =
      options?.ensuredTodoSheets ?? (await listSpreadsheetSheets(accessToken, todoFileId))
    if (todoSheets.some((s) => s.title === TODO_SHEET_TITLE)) {
      const rows = await readTabValues(accessToken, todoFileId, TODO_SHEET_TITLE)
      assertTabHeaderOrThrow(TODO_FILE_NAME, todoFileId, TODO_SHEET_TITLE, rows)
      todoRecords = parseTodoSheetRows(rows, year, syncedAt)
    }
  } else if (options?.includePrevYearTodos) {
    // Legacy prev-year incomplete ToDos fallback before `Logpia ToDo` exists
    const py = year - 1
    const prevId = folderFiles.byYear.get(py)
    if (prevId) {
      const prevSheets = await listSpreadsheetSheets(accessToken, prevId)
      if (prevSheets.some((s) => s.title === TODO_SHEET_TITLE)) {
        const prevRows = await readTabValues(accessToken, prevId, TODO_SHEET_TITLE)
        assertTabHeaderOrThrow(`Logpia ${py}`, prevId, TODO_SHEET_TITLE, prevRows)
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
    records: [...diaryRecords, ...todoRecords],
    ...(prevYear !== undefined ? { prevYear, prevYearIncompleteTodos } : {}),
    ...(hasLegacyTabs ? { hasLegacyTabs: true } : {}),
    spreadsheetId: targetId,
    spreadsheetUrl: targetId ? spreadsheetEditUrl(targetId) : null,
    todoSpreadsheetId: todoFileId,
    todoSpreadsheetUrl: todoFileId ? spreadsheetEditUrl(todoFileId) : null,
    folderId,
    folderUrl: folderViewUrl(folderId),
    ...(options?.createdNewSpreadsheet ? { createdNewSpreadsheet: true } : {}),
    syncedAt,
  }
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
  const folderId = await findLogpiaFolder(accessToken)
  if (!folderId) {
    return {
      year,
      availableYears: [],
      records: [],
      spreadsheetId: null,
      spreadsheetUrl: null,
      todoSpreadsheetId: null,
      todoSpreadsheetUrl: null,
      folderId: null,
      folderUrl: null,
      syncedAt,
    }
  }

  const folderFiles = await listFolderSpreadsheets(accessToken, folderId)
  return readPullResult(accessToken, folderId, folderFiles, year, syncedAt, options)
}

interface PreparedBucket {
  fileName: string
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

  const folderId = await ensureLogpiaFolder(accessToken)
  const folderFiles = await listFolderSpreadsheets(accessToken, folderId)

  // Group diary changes by record year (`Logpia YYYY` / `日記`) and all ToDo changes into the single `Logpia ToDo` (`ToDo`) bucket
  const diaryBuckets = new Map<number, SyncRecord[]>()
  const todoChanges: SyncRecord[] = []

  for (const record of changes) {
    if (!record || !record.id) continue
    const tabName = resolveRecordTab(record)
    if (tabName === TODO_SHEET_TITLE) {
      todoChanges.push(record)
    } else {
      const y = resolveDiaryYear(record, targetYear)
      const list = diaryBuckets.get(y) ?? []
      list.push(record)
      diaryBuckets.set(y, list)
    }
  }

  // Phase 1: Ensure target files (only when non-delete writes exist) and validate ALL headers BEFORE any writes/deletes
  const preparedBuckets: PreparedBucket[] = []
  let ensuredTargetDiarySheets: SheetInfo[] | undefined
  let ensuredTodoSheets: SheetInfo[] | undefined
  let createdNewSpreadsheet = false

  for (const [year, bucketChanges] of diaryBuckets.entries()) {
    const hasWrites = bucketChanges.some((c) => c.syncStatus !== 'deleted')
    let spreadsheetId: string | null = folderFiles.byYear.get(year) ?? null
    let sheets: SheetInfo[]

    if (!hasWrites) {
      if (!spreadsheetId) continue
      sheets = await listSpreadsheetSheets(accessToken, spreadsheetId)
    } else {
      const ensured = await ensureYearSpreadsheet(accessToken, folderId, year, folderFiles)
      spreadsheetId = ensured.spreadsheetId
      sheets = ensured.sheets
      if (ensured.createdNew) createdNewSpreadsheet = true
    }

    if (year === targetYear) ensuredTargetDiarySheets = sheets

    const sheetInfo = sheets.find((s) => s.title === DIARY_SHEET_TITLE)
    if (!sheetInfo) continue

    const fileName = `Logpia ${year}`
    const rows = await readTabValues(accessToken, spreadsheetId, DIARY_SHEET_TITLE)
    assertTabHeaderOrThrow(fileName, spreadsheetId, DIARY_SHEET_TITLE, rows)

    preparedBuckets.push({
      fileName,
      tabName: DIARY_SHEET_TITLE,
      spreadsheetId,
      sheetInfo,
      rows,
      changes: bucketChanges,
    })
  }

  if (todoChanges.length > 0) {
    const hasWrites = todoChanges.some((c) => c.syncStatus !== 'deleted')
    let spreadsheetId: string | null = folderFiles.todoFileId
    let sheets: SheetInfo[] | null = null

    if (!hasWrites) {
      if (spreadsheetId) {
        sheets = await listSpreadsheetSheets(accessToken, spreadsheetId)
      }
    } else {
      const ensured = await ensureTodoSpreadsheet(accessToken, folderId, targetYear, folderFiles)
      spreadsheetId = ensured.spreadsheetId
      sheets = ensured.sheets
      if (ensured.createdNew) createdNewSpreadsheet = true
    }

    if (spreadsheetId && sheets) {
      ensuredTodoSheets = sheets
      const sheetInfo = sheets.find((s) => s.title === TODO_SHEET_TITLE)
      if (sheetInfo) {
        const rows = await readTabValues(accessToken, spreadsheetId, TODO_SHEET_TITLE)
        assertTabHeaderOrThrow(TODO_FILE_NAME, spreadsheetId, TODO_SHEET_TITLE, rows)
        preparedBuckets.push({
          fileName: TODO_FILE_NAME,
          tabName: TODO_SHEET_TITLE,
          spreadsheetId,
          sheetInfo,
          rows,
          changes: todoChanges,
        })
      }
    }
  }

  // Phase 2: Apply pinpoint updates, row deletions (descending), and bottom appends (always RAW)
  for (const bucket of preparedBuckets) {
    const { spreadsheetId, sheetInfo, tabName, rows, changes: tabChanges } = bucket

    if (rows.length === 0 || isRowEmpty(rows[0] ?? [])) {
      await writeTabHeaderRow(accessToken, spreadsheetId, tabName)
    }

    const expectedHeaders = getExpectedHeaders(tabName)
    const headerIndex = buildHeaderIndex(rows[0] ?? [], expectedHeaders)
    const idFallbackCol = tabName === DIARY_SHEET_TITLE ? DIARY_COL.ID : TODO_COL.ID
    const bodyFallbackCol = tabName === DIARY_SHEET_TITLE ? DIARY_COL.BODY : TODO_COL.BODY

    // Build ID -> 1-based row number map (row 1 is header)
    const idToRow = new Map<string, number>()
    for (let i = 1; i < rows.length; i += 1) {
      const existingId = String(
        getCellByHeader(rows[i] ?? [], headerIndex, 'ID', idFallbackCol) ?? '',
      ).trim()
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
        const cellA = String(
          getCellByHeader(targetRow, headerIndex, 'ID', idFallbackCol) ?? '',
        ).trim()
        const cellBody = String(
          getCellByHeader(targetRow, headerIndex, '本文', bodyFallbackCol) ?? '',
        )
        const bodyMatches =
          record.originalBody === undefined || cellBody === record.originalBody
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
    let deletedCount = 0
    if (deleteRowNumbers.length > 0) {
      const sortedDesc = Array.from(new Set(deleteRowNumbers)).sort((a, b) => b - a)
      deletedCount = sortedDesc.length
      const requests: Array<Record<string, unknown>> = []
      let paddedBlankRow = false
      if (sheetInfo.rowCount !== undefined && sheetInfo.rowCount - sortedDesc.length <= 1) {
        paddedBlankRow = true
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
      if (sheetInfo.rowCount !== undefined) {
        sheetInfo.rowCount = sheetInfo.rowCount + (paddedBlankRow ? 1 : 0) - sortedDesc.length
      }
    }

    // 3. Explicit A-column-anchored writes at bottom (prevents table auto-detection right-shift,
    //    expands grid past rowCount, and reserves rows via insertDimension against concurrent writes; always RAW)
    const nextStartRow = Math.max(2, rows.length - deletedCount + 1)
    await appendRowsRaw(accessToken, spreadsheetId, tabName, appends, nextStartRow, sheetInfo, true)
  }

  // Final Pull (Push-then-Pull in 1 round-trip, read-only if targetYear does not exist)
  const syncedAt = new Date().toISOString()
  return readPullResult(accessToken, folderId, folderFiles, targetYear, syncedAt, {
    includePrevYearTodos: options?.includePrevYearTodos,
    ensuredDiarySheets: ensuredTargetDiarySheets,
    ensuredTodoSheets,
    createdNewSpreadsheet,
  })
}
