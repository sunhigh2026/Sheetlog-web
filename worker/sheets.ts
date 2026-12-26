import {
  getYearFromDateString,
  normalizeDueDate,
  normalizePriority,
  parseDateTime,
  parseMood,
  parseTags,
  priorityToJa,
  type PullYearResponse,
  type SyncPriority,
  type SyncRecord,
} from '../shared/sync'

export type { PullYearResponse, SyncPriority, SyncRecord }

const DRIVE_API = 'https://www.googleapis.com/drive/v3'
const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets'

const FOLDER_NAME = 'SheetLog'
const UNIFIED_SHEET_TITLE = 'SheetLog'
const HEADERS_A_TO_H = ['ID', '日時', '種別', '本文', 'タグ', '気分・状態', '期限', '優先度']

export class SheetsApiError extends Error {
  readonly code: 'auth_expired' | 'quota' | 'permission' | 'network'
  readonly status: number

  constructor(code: 'auth_expired' | 'quota' | 'permission' | 'network', message: string, status: number) {
    super(message)
    this.name = 'SheetsApiError'
    this.code = code
    this.status = status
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

export function isLegacySixColumnHeader(headerRow: unknown[]): boolean {
  const col0 = String(headerRow[0] ?? '').trim()
  const col1 = String(headerRow[1] ?? '').trim()
  return col0 === '日付' && col1 === '時刻'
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

    if (res.status === 403 && (reason === 'storageQuotaExceeded' || message.toLowerCase().includes('quota'))) {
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

  // Fallback for legacy folders not directly under root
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
  const list = (meta.sheets ?? [])
    .map((s) => s.properties)
    .filter((p): p is { sheetId?: number; title?: string; gridProperties?: { rowCount?: number } } => Boolean(p))
    .map((p) => ({
      sheetId: p.sheetId ?? 0,
      title: p.title ?? 'Sheet1',
      rowCount: p.gridProperties?.rowCount,
    }))
  return list.length > 0 ? list : [{ sheetId: 0, title: 'Sheet1' }]
}

async function writeHeaderRow(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
): Promise<void> {
  const rangeStr = `${quoteSheetTitle(sheetTitle)}!A1:H1`
  await googleFetch(
    accessToken,
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(rangeStr)}?valueInputOption=RAW`,
    {
      method: 'PUT',
      body: JSON.stringify({
        range: rangeStr,
        majorDimension: 'ROWS',
        values: [HEADERS_A_TO_H],
      }),
    },
  )
}

async function findYearSpreadsheet(
  accessToken: string,
  folderId: string,
  year: number,
): Promise<{ spreadsheetId: string; sheets: SheetInfo[] } | null> {
  const fileName = `SheetLog ${year}`
  const q = `'${escapeDriveQuery(folderId)}' in parents and name = '${escapeDriveQuery(fileName)}' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`
  const list = await googleFetch<{ files?: DriveFileMeta[] }>(
    accessToken,
    `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&orderBy=createdTime%20asc&pageSize=10`,
  )

  if (!list.files?.[0]?.id) {
    return null
  }
  const spreadsheetId = list.files[0].id
  const sheets = await listSpreadsheetSheets(accessToken, spreadsheetId)
  return { spreadsheetId, sheets }
}

async function ensureYearSpreadsheet(
  accessToken: string,
  folderId: string,
  year: number,
): Promise<{ spreadsheetId: string; sheets: SheetInfo[] }> {
  const existing = await findYearSpreadsheet(accessToken, folderId, year)
  if (existing) {
    return existing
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
  const sheets = await listSpreadsheetSheets(accessToken, spreadsheetId)
  const primary = sheets[0]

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
                sheetId: primary.sheetId,
                gridProperties: { frozenRowCount: 1 },
              },
              fields: 'gridProperties.frozenRowCount',
            },
          },
          {
            addProtectedRange: {
              protectedRange: {
                range: { sheetId: primary.sheetId },
                description: 'SheetLogが自動管理するシートです。列構成の変更にご注意ください。',
                warningOnly: true,
              },
            },
          },
        ],
      }),
    },
  )

  await writeHeaderRow(accessToken, spreadsheetId, primary.title)
  return { spreadsheetId, sheets }
}

async function readSheetValues(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
): Promise<unknown[][]> {
  const rangeStr = `${quoteSheetTitle(sheetTitle)}!A1:H`
  const res = await googleFetch<{ values?: unknown[][] }>(
    accessToken,
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(rangeStr)}?valueRenderOption=FORMATTED_VALUE`,
  )
  return res.values ?? []
}

function resolveTargetSheetForRead(sheets: SheetInfo[]): SheetInfo {
  const unified = sheets.find((s) => s.title === UNIFIED_SHEET_TITLE)
  return unified ?? sheets[0]
}

async function resolveTargetSheetForWrite(
  accessToken: string,
  spreadsheetId: string,
  sheets: SheetInfo[],
  year: number,
): Promise<{ sheet: SheetInfo; rows: unknown[][] }> {
  const unified = sheets.find((s) => s.title === UNIFIED_SHEET_TITLE)
  if (unified) {
    const rows = await readSheetValues(accessToken, spreadsheetId, unified.title)
    return { sheet: unified, rows }
  }

  const first = sheets[0]
  const rows = await readSheetValues(accessToken, spreadsheetId, first.title)
  if (rows.length === 0 || !isLegacySixColumnHeader(rows[0] ?? [])) {
    return { sheet: first, rows }
  }

  // Legacy 6-column sheet detected: keep original tab untouched as backup and migrate into a unified A-H tab
  const nowIso = new Date().toISOString()
  const legacyRecords = parseSheetRows(rows, year, nowIso)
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
            addSheet: {
              properties: {
                title: UNIFIED_SHEET_TITLE,
                gridProperties: {
                  frozenRowCount: 1,
                  rowCount: Math.max(100, legacyRecords.length + 20),
                },
              },
            },
          },
        ],
      }),
    },
  )

  const addedProps = addRes.replies?.[0]?.addSheet?.properties
  const migratedSheet: SheetInfo = {
    sheetId: addedProps?.sheetId ?? 0,
    title: addedProps?.title ?? UNIFIED_SHEET_TITLE,
    rowCount: addedProps?.gridProperties?.rowCount ?? Math.max(100, legacyRecords.length + 20),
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
                range: { sheetId: migratedSheet.sheetId },
                description: 'SheetLogが自動管理するシートです。列構成の変更にご注意ください。',
                warningOnly: true,
              },
            },
          },
        ],
      }),
    },
  )

  const migratedValues: (string | number)[][] = [
    HEADERS_A_TO_H,
    ...legacyRecords.map(recordToRowTuple),
  ]
  const writeRange = `${quoteSheetTitle(migratedSheet.title)}!A1:H${migratedValues.length}`
  await googleFetch(
    accessToken,
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(writeRange)}?valueInputOption=RAW`,
    {
      method: 'PUT',
      body: JSON.stringify({
        range: writeRange,
        majorDimension: 'ROWS',
        values: migratedValues,
      }),
    },
  )

  return { sheet: migratedSheet, rows: migratedValues }
}

export function recordToRowTuple(record: SyncRecord): (string | number)[] {
  const dateTime = `${record.date} ${record.time}`
  if (record.type === 'todo') {
    return [
      record.id,
      dateTime,
      'ToDo',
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
    '日記',
    record.body,
    record.tags.join(','),
    Number(record.mood ?? 3),
    '',
    '',
  ]
}

export function parseSheetRows(rows: unknown[][], fallbackYear: number, syncedAt: string): SyncRecord[] {
  if (rows.length === 0) return []
  const header = rows[0] ?? []
  const col0 = String(header[0] ?? '').trim()

  // Legacy 6-column diary format compatibility (A:日付 B:時刻 C:曜日 D:気分 E:タグ F:本文)
  if (isLegacySixColumnHeader(header)) {
    const legacyRecords: SyncRecord[] = []
    for (let i = 1; i < rows.length; i += 1) {
      const row = rows[i] ?? []
      const date = String(row[0] ?? '').trim()
      const time = String(row[1] ?? '').trim() || '00:00'
      const body = String(row[5] ?? '')
      if (!date && !body.trim()) continue
      const parsedDt = parseDateTime(`${date} ${time}`, fallbackYear)
      legacyRecords.push({
        id: `legacy_${fallbackYear}_row_${i + 1}`,
        type: 'diary',
        date: parsedDt.date,
        time: parsedDt.time,
        body,
        tags: parseTags(row[4]),
        mood: parseMood(row[3]),
        dueDate: null,
        priority: null,
        updatedAt: syncedAt,
        syncStatus: 'synced',
      })
    }
    return legacyRecords
  }

  const startIndex = col0 === 'ID' || col0.toLowerCase() === 'id' ? 1 : 0
  const records: SyncRecord[] = []

  for (let i = startIndex; i < rows.length; i += 1) {
    const row = rows[i] ?? []
    const id = String(row[0] ?? '').trim()
    const body = String(row[3] ?? '')
    if (!id && !body.trim()) continue

    const { date, time } = parseDateTime(row[1], fallbackYear)
    const rawType = String(row[2] ?? '').trim().toLowerCase()
    const isTodo = rawType === 'todo' || rawType === 'タスク'
    const tags = parseTags(row[4])

    if (isTodo) {
      const rawStatus = String(row[5] ?? '').trim()
      records.push({
        id: id || `row_${fallbackYear}_${i + 1}`,
        type: 'todo',
        date,
        time,
        body,
        tags,
        status: rawStatus === '完了' || rawStatus.toLowerCase() === 'done' ? '完了' : '未完了',
        dueDate: normalizeDueDate(row[6]),
        priority: normalizePriority(row[7]),
        updatedAt: syncedAt,
        syncStatus: 'synced',
      })
    } else {
      records.push({
        id: id || `row_${fallbackYear}_${i + 1}`,
        type: 'diary',
        date,
        time,
        body,
        tags,
        mood: parseMood(row[5]),
        dueDate: null,
        priority: null,
        updatedAt: syncedAt,
        syncStatus: 'synced',
      })
    }
  }

  return records
}

function getRecordYear(record: SyncRecord, fallbackYear: number): number {
  return getYearFromDateString(record.date, fallbackYear)
}

/**
 * Read-only pull: never creates Drive folders or empty spreadsheets on GET.
 */
export async function pullYear(accessToken: string, year: number): Promise<PullYearResponse> {
  const syncedAt = new Date().toISOString()
  const folderId = await findSheetLogFolder(accessToken)
  if (!folderId) {
    return {
      year,
      records: [],
      spreadsheetId: null,
      spreadsheetUrl: null,
      folderId: null,
      folderUrl: null,
      syncedAt,
    }
  }

  const found = await findYearSpreadsheet(accessToken, folderId, year)
  if (!found) {
    return {
      year,
      records: [],
      spreadsheetId: null,
      spreadsheetUrl: null,
      folderId,
      folderUrl: `https://drive.google.com/drive/folders/${folderId}`,
      syncedAt,
    }
  }

  const sheet = resolveTargetSheetForRead(found.sheets)
  const rows = await readSheetValues(accessToken, found.spreadsheetId, sheet.title)

  return {
    year,
    records: parseSheetRows(rows, year, syncedAt),
    spreadsheetId: found.spreadsheetId,
    spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${found.spreadsheetId}/edit`,
    folderId,
    folderUrl: `https://drive.google.com/drive/folders/${folderId}`,
    syncedAt,
  }
}

export async function pushBatchAndPull(
  accessToken: string,
  targetYear: number,
  changes: SyncRecord[],
): Promise<PullYearResponse> {
  // If there are no actual writes, behave as read-only pull (no empty sheet creation)
  if (changes.length === 0) {
    return pullYear(accessToken, targetYear)
  }

  const folderId = await ensureSheetLogFolder(accessToken)
  const groupedByYear = new Map<number, SyncRecord[]>()

  for (const record of changes) {
    if (!record || !record.id) continue
    const y = getRecordYear(record, targetYear)
    const bucket = groupedByYear.get(y) ?? []
    bucket.push(record)
    groupedByYear.set(y, bucket)
  }

  let targetMeta: { spreadsheetId: string; sheet: SheetInfo } | null = null

  for (const [year, yearChanges] of groupedByYear.entries()) {
    const ensured = await ensureYearSpreadsheet(accessToken, folderId, year)
    const { sheet, rows } = await resolveTargetSheetForWrite(
      accessToken,
      ensured.spreadsheetId,
      ensured.sheets,
      year,
    )
    if (year === targetYear) {
      targetMeta = { spreadsheetId: ensured.spreadsheetId, sheet }
    }
    if (yearChanges.length === 0) continue

    const headerRow = rows[0] ?? []
    const col0 = String(headerRow[0] ?? '').trim()

    // Ensure A:H header exists (safely upgrades empty or 6-col unified sheets without dropping data)
    if (rows.length === 0) {
      await writeHeaderRow(accessToken, ensured.spreadsheetId, sheet.title)
    } else if ((col0 === 'ID' || col0.toLowerCase() === 'id') && headerRow.length < 8) {
      await writeHeaderRow(accessToken, ensured.spreadsheetId, sheet.title)
    }

    // Build ID -> 1-based row number map (skip row 1 header)
    const idToRow = new Map<string, number>()
    const hasHeader = rows.length > 0 && (col0 === 'ID' || col0.toLowerCase() === 'id')
    const startIdx = hasHeader ? 1 : 0
    for (let i = startIdx; i < rows.length; i += 1) {
      const existingId = String(rows[i]?.[0] ?? '').trim()
      if (existingId) {
        idToRow.set(existingId, i + 1)
      }
    }

    // Deduplicate changes per ID (last write wins inside a single batch)
    const deduped = new Map<string, SyncRecord>()
    for (const c of yearChanges) {
      deduped.set(c.id, c)
    }

    const updates: Array<{ range: string; majorDimension: 'ROWS'; values: (string | number)[][] }> = []
    const appends: (string | number)[][] = []
    const deleteRowNumbers: number[] = []

    const quotedTitle = quoteSheetTitle(sheet.title)

    for (const record of deduped.values()) {
      const existingRow = idToRow.get(record.id)
      if (record.syncStatus === 'deleted') {
        if (existingRow) {
          deleteRowNumbers.push(existingRow)
        }
        continue
      }

      const tuple = recordToRowTuple(record)
      if (existingRow) {
        updates.push({
          range: `${quotedTitle}!A${existingRow}:H${existingRow}`,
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
        `${SHEETS_API}/${encodeURIComponent(ensured.spreadsheetId)}/values:batchUpdate`,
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
      if (sheet.rowCount !== undefined && sheet.rowCount - sortedDesc.length <= 1) {
        requests.push({
          appendDimension: {
            sheetId: sheet.sheetId,
            dimension: 'ROWS',
            length: 1,
          },
        })
      }
      for (const rowNum of sortedDesc) {
        requests.push({
          deleteDimension: {
            range: {
              sheetId: sheet.sheetId,
              dimension: 'ROWS',
              startIndex: rowNum - 1,
              endIndex: rowNum,
            },
          },
        })
      }
      await googleFetch(
        accessToken,
        `${SHEETS_API}/${encodeURIComponent(ensured.spreadsheetId)}:batchUpdate`,
        {
          method: 'POST',
          body: JSON.stringify({ requests }),
        },
      )
    }

    // 3. Safe appends at bottom (never overwrites other devices' rows; always RAW)
    if (appends.length > 0) {
      const appendRange = `${quotedTitle}!A:H`
      await googleFetch(
        accessToken,
        `${SHEETS_API}/${encodeURIComponent(ensured.spreadsheetId)}/values/${encodeURIComponent(appendRange)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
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

  // Final Pull of targetYear (Push-then-Pull in 1 round-trip; read-only if targetYear still doesn't exist)
  if (!targetMeta) {
    const foundTarget = await findYearSpreadsheet(accessToken, folderId, targetYear)
    if (!foundTarget) {
      return {
        year: targetYear,
        records: [],
        spreadsheetId: null,
        spreadsheetUrl: null,
        folderId,
        folderUrl: `https://drive.google.com/drive/folders/${folderId}`,
        syncedAt: new Date().toISOString(),
      }
    }
    targetMeta = {
      spreadsheetId: foundTarget.spreadsheetId,
      sheet: resolveTargetSheetForRead(foundTarget.sheets),
    }
  }

  const finalRows = await readSheetValues(accessToken, targetMeta.spreadsheetId, targetMeta.sheet.title)
  const syncedAt = new Date().toISOString()

  return {
    year: targetYear,
    records: parseSheetRows(finalRows, targetYear, syncedAt),
    spreadsheetId: targetMeta.spreadsheetId,
    spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${targetMeta.spreadsheetId}/edit`,
    folderId,
    folderUrl: `https://drive.google.com/drive/folders/${folderId}`,
    syncedAt,
  }
}
