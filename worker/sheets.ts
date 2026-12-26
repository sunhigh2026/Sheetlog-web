const DRIVE_API = 'https://www.googleapis.com/drive/v3'
const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets'

const FOLDER_NAME = 'SheetLog'
const HEADERS_A_TO_H = ['ID', '日時', '種別', '本文', 'タグ', '気分・状態', '期限', '優先度']

export type SyncPriority = 'high' | 'medium' | 'low'

export interface SyncRecord {
  id: string
  type: 'diary' | 'todo'
  date: string // YYYY-MM-DD
  time: string // HH:mm
  body: string
  tags: string[]
  mood?: 1 | 2 | 3 | 4 | 5
  status?: '未完了' | '完了'
  dueDate?: string | null
  priority?: SyncPriority | null
  updatedAt: string
  syncStatus: 'synced' | 'pending' | 'deleted'
}

export interface PullYearResponse {
  year: number
  records: SyncRecord[]
  spreadsheetId: string
  spreadsheetUrl: string
  folderId: string
  folderUrl: string
  syncedAt: string
}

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
}

function escapeDriveQuery(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
}

function quoteSheetTitle(title: string): string {
  return `'${title.replace(/'/g, "''")}'`
}

function parsePriorityCompat(raw: unknown): SyncPriority | null {
  const s = String(raw ?? '').trim().toLowerCase()
  if (s === 'high' || s === '高' || s === 'must') return 'high'
  if (s === 'medium' || s === '中') return 'medium'
  if (s === 'low' || s === '低') return 'low'
  return null
}

function priorityToJa(priority?: SyncPriority | null): string {
  if (priority === 'high') return '高'
  if (priority === 'medium') return '中'
  if (priority === 'low') return '低'
  return ''
}

function parseDueDateCompat(raw: unknown): string | null {
  const s = String(raw ?? '').trim()
  if (!s || s === 'なし' || s === '-') return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
  const slash = s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/)
  if (slash) {
    return `${slash[1]}-${slash[2].padStart(2, '0')}-${slash[3].padStart(2, '0')}`
  }
  return s
}

function parseDateTime(raw: unknown, fallbackYear: number): { date: string; time: string } {
  const s = String(raw ?? '').trim()
  const match = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{1,2}))?/)
  if (match) {
    return {
      date: `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`,
      time: `${(match[4] ?? '00').padStart(2, '0')}:${(match[5] ?? '00').padStart(2, '0')}`,
    }
  }
  return { date: `${fallbackYear}-01-01`, time: '00:00' }
}

function parseMood(raw: unknown): 1 | 2 | 3 | 4 | 5 {
  const n = Number(raw)
  if (n === 1 || n === 2 || n === 3 || n === 4 || n === 5) return n
  return 3
}

function parseTags(raw: unknown): string[] {
  if (typeof raw !== 'string' || !raw.trim()) return []
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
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

async function ensureSheetLogFolder(accessToken: string): Promise<string> {
  const q = `name = '${escapeDriveQuery(FOLDER_NAME)}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  const list = await googleFetch<{ files?: DriveFileMeta[] }>(
    accessToken,
    `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&orderBy=createdTime%20asc&pageSize=10`,
  )
  if (list.files?.[0]?.id) {
    return list.files[0].id
  }

  const created = await googleFetch<DriveFileMeta>(
    accessToken,
    `${DRIVE_API}/files?fields=id,name`,
    {
      method: 'POST',
      body: JSON.stringify({
        name: FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    },
  )
  return created.id
}

async function getFirstSheetInfo(accessToken: string, spreadsheetId: string): Promise<SheetInfo> {
  const meta = await googleFetch<{
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>
  }>(
    accessToken,
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties(sheetId,title)`,
  )
  const first = meta.sheets?.[0]?.properties
  return {
    sheetId: first?.sheetId ?? 0,
    title: first?.title ?? 'Sheet1',
  }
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

async function ensureYearSpreadsheet(
  accessToken: string,
  folderId: string,
  year: number,
): Promise<{ spreadsheetId: string; sheet: SheetInfo }> {
  const fileName = `SheetLog ${year}`
  const q = `'${escapeDriveQuery(folderId)}' in parents and name = '${escapeDriveQuery(fileName)}' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`
  const list = await googleFetch<{ files?: DriveFileMeta[] }>(
    accessToken,
    `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&orderBy=createdTime%20asc&pageSize=10`,
  )

  if (list.files?.[0]?.id) {
    const spreadsheetId = list.files[0].id
    const sheet = await getFirstSheetInfo(accessToken, spreadsheetId)
    return { spreadsheetId, sheet }
  }

  // Create new spreadsheet in SheetLog folder (compatible with drive.file minimal scope)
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
  const sheet = await getFirstSheetInfo(accessToken, spreadsheetId)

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
                sheetId: sheet.sheetId,
                gridProperties: { frozenRowCount: 1 },
              },
              fields: 'gridProperties.frozenRowCount',
            },
          },
          {
            addProtectedRange: {
              protectedRange: {
                range: { sheetId: sheet.sheetId },
                description: 'SheetLogが自動管理するシートです。列構成の変更にご注意ください。',
                warningOnly: true,
              },
            },
          },
        ],
      }),
    },
  )

  await writeHeaderRow(accessToken, spreadsheetId, sheet.title)
  return { spreadsheetId, sheet }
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

function recordToRowTuple(record: SyncRecord): (string | number)[] {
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

function parseSheetRows(rows: unknown[][], fallbackYear: number, syncedAt: string): SyncRecord[] {
  if (rows.length === 0) return []
  const header = rows[0] ?? []
  const col0 = String(header[0] ?? '').trim()
  const col1 = String(header[1] ?? '').trim()

  // Legacy 6-column diary format compatibility (A:日付 B:時刻 C:曜日 D:気分 E:タグ F:本文)
  if (col0 === '日付' && col1 === '時刻') {
    const legacyRecords: SyncRecord[] = []
    for (let i = 1; i < rows.length; i += 1) {
      const row = rows[i] ?? []
      const date = String(row[0] ?? '').trim()
      const time = String(row[1] ?? '').trim() || '00:00'
      const body = String(row[5] ?? '')
      if (!date && !body.trim()) continue
      legacyRecords.push({
        id: `legacy_${fallbackYear}_row_${i + 1}`,
        type: 'diary',
        date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : `${fallbackYear}-01-01`,
        time,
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
        dueDate: parseDueDateCompat(row[6]),
        priority: parsePriorityCompat(row[7]),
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
  const y = Number(String(record.date ?? '').slice(0, 4))
  return Number.isFinite(y) && y >= 1970 && y <= 2999 ? y : fallbackYear
}

export async function pullYear(accessToken: string, year: number): Promise<PullYearResponse> {
  const folderId = await ensureSheetLogFolder(accessToken)
  const { spreadsheetId, sheet } = await ensureYearSpreadsheet(accessToken, folderId, year)
  const rows = await readSheetValues(accessToken, spreadsheetId, sheet.title)
  const syncedAt = new Date().toISOString()

  return {
    year,
    records: parseSheetRows(rows, year, syncedAt),
    spreadsheetId,
    spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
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
  const folderId = await ensureSheetLogFolder(accessToken)
  const groupedByYear = new Map<number, SyncRecord[]>()

  for (const record of changes) {
    if (!record || !record.id) continue
    const y = getRecordYear(record, targetYear)
    const bucket = groupedByYear.get(y) ?? []
    bucket.push(record)
    groupedByYear.set(y, bucket)
  }

  if (!groupedByYear.has(targetYear)) {
    groupedByYear.set(targetYear, [])
  }

  let targetMeta: { spreadsheetId: string; sheet: SheetInfo } | null = null

  for (const [year, yearChanges] of groupedByYear.entries()) {
    const ensured = await ensureYearSpreadsheet(accessToken, folderId, year)
    if (year === targetYear) {
      targetMeta = ensured
    }
    if (yearChanges.length === 0) continue

    const rows = await readSheetValues(accessToken, ensured.spreadsheetId, ensured.sheet.title)
    const headerRow = rows[0] ?? []
    const col0 = String(headerRow[0] ?? '').trim()

    // Ensure A:H header exists (safely upgrades empty or 6-col unified sheets without dropping data)
    if (rows.length === 0) {
      await writeHeaderRow(accessToken, ensured.spreadsheetId, ensured.sheet.title)
    } else if ((col0 === 'ID' || col0.toLowerCase() === 'id') && headerRow.length < 8) {
      await writeHeaderRow(accessToken, ensured.spreadsheetId, ensured.sheet.title)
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

    const quotedTitle = quoteSheetTitle(ensured.sheet.title)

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

    // 1. Pinpoint updates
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

    // 2. Delete rows in descending order so earlier row indices remain valid
    if (deleteRowNumbers.length > 0) {
      const sortedDesc = Array.from(new Set(deleteRowNumbers)).sort((a, b) => b - a)
      await googleFetch(
        accessToken,
        `${SHEETS_API}/${encodeURIComponent(ensured.spreadsheetId)}:batchUpdate`,
        {
          method: 'POST',
          body: JSON.stringify({
            requests: sortedDesc.map((rowNum) => ({
              deleteDimension: {
                range: {
                  sheetId: ensured.sheet.sheetId,
                  dimension: 'ROWS',
                  startIndex: rowNum - 1,
                  endIndex: rowNum,
                },
              },
            })),
          }),
        },
      )
    }

    // 3. Safe appends at bottom (never overwrites other devices' rows)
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

  // Final Pull of targetYear (Push-then-Pull in 1 round-trip)
  const finalMeta = targetMeta ?? (await ensureYearSpreadsheet(accessToken, folderId, targetYear))
  const finalRows = await readSheetValues(accessToken, finalMeta.spreadsheetId, finalMeta.sheet.title)
  const syncedAt = new Date().toISOString()

  return {
    year: targetYear,
    records: parseSheetRows(finalRows, targetYear, syncedAt),
    spreadsheetId: finalMeta.spreadsheetId,
    spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${finalMeta.spreadsheetId}/edit`,
    folderId,
    folderUrl: `https://drive.google.com/drive/folders/${folderId}`,
    syncedAt,
  }
}
