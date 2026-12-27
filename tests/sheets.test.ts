import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DIARY_HEADERS,
  DIARY_SHEET_TITLE,
  SHEET_PROTECTION_DESCRIPTION,
  TODO_HEADERS,
  TODO_SHEET_TITLE,
  normalizeDueDate,
  parseOptionalDateTime,
  parseOptionalMood,
  validateSyncRecord,
  validateTabHeader,
} from '../shared/sync'
import {
  SheetsApiError,
  parseDiarySheetRows,
  parseTodoSheetRows,
  pullYear,
  pushBatchAndPull,
  recordToTabRowTuple,
} from '../worker/sheets'

const SYNCED_AT = '2026-12-26T12:00:00.000Z'

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('sheets parsing, schema guard, and manual rows', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('parses separated 日記 (A-E) and ToDo (A-G) rows accurately', () => {
    const diaryRows = [
      [...DIARY_HEADERS],
      ['id-1', '2026-12-26 09:30', '静かな朝', '日常, 朝', '5'],
      ['', '', '手打ちメモ', '', ''],
      ['', '不正な日付', '日付が壊れた行', 'メモ', '2'],
      ['', '', '', '', ''],
    ]
    const diary = parseDiarySheetRows(diaryRows, 2026, SYNCED_AT)
    expect(diary).toHaveLength(3)
    expect(diary[0]).toMatchObject({
      id: 'id-1',
      type: 'diary',
      date: '2026-12-26',
      time: '09:30',
      mood: 5,
      tags: ['日常', '朝'],
      body: '静かな朝',
      sheetYear: 2026,
      sheetTab: DIARY_SHEET_TITLE,
      sheetRowNumber: 2,
    })
    expect(diary[1]).toMatchObject({
      id: 'row_2026_diary_3',
      date: '',
      time: '',
      dateUnknown: true,
      mood: null,
      body: '手打ちメモ',
      sheetYear: 2026,
      sheetTab: DIARY_SHEET_TITLE,
      sheetRowNumber: 3,
      missingSheetId: true,
    })
    expect(diary[2]).toMatchObject({
      id: 'row_2026_diary_4',
      date: '',
      time: '',
      dateUnknown: true,
      mood: 2,
      body: '日付が壊れた行',
      sheetRowNumber: 4,
      missingSheetId: true,
    })

    const todoRows = [
      [...TODO_HEADERS],
      ['t-1', '2026-12-26 10:00', '資料作成', '仕事', '未完了', '2026/12/28', '高'],
      ['t-2', '2026-12-26', '旧Must', '', '完了', '不正な日付', 'Must'],
      ['', '', '手打ちToDo', '', '', '', ''],
    ]
    const todos = parseTodoSheetRows(todoRows, 2026, SYNCED_AT)
    expect(todos).toHaveLength(3)
    expect(todos[0]).toMatchObject({
      id: 't-1',
      type: 'todo',
      date: '2026-12-26',
      time: '10:00',
      status: '未完了',
      dueDate: '2026-12-28',
      priority: 'high',
      sheetYear: 2026,
      sheetTab: TODO_SHEET_TITLE,
      sheetRowNumber: 2,
    })
    expect(todos[1]).toMatchObject({
      id: 't-2',
      date: '2026-12-26',
      time: '',
      status: '完了',
      dueDate: null,
      priority: 'high',
    })
    expect(todos[2]).toMatchObject({
      id: 'row_2026_todo_4',
      date: '',
      time: '',
      dateUnknown: true,
      status: '未完了',
      missingSheetId: true,
      sheetRowNumber: 4,
    })
  })

  it('validates row-1 headers strictly against missing, reordered, or renamed columns', () => {
    expect(validateTabHeader([...DIARY_HEADERS], DIARY_HEADERS)).toBe(true)
    expect(validateTabHeader([...DIARY_HEADERS, '備考'], DIARY_HEADERS)).toBe(true)
    expect(validateTabHeader(['ID', '日時', '本文', 'タグ'], DIARY_HEADERS)).toBe(false)
    expect(validateTabHeader(['ID', '本文', '日時', 'タグ', '気分'], DIARY_HEADERS)).toBe(false)
    expect(validateTabHeader(['ID', '日付', '本文', 'タグ', '気分'], DIARY_HEADERS)).toBe(false)

    expect(validateTabHeader([...TODO_HEADERS], TODO_HEADERS)).toBe(true)
    expect(validateTabHeader(['ID', '作成日時', '本文', 'タグ', '状態', '期限'], TODO_HEADERS)).toBe(
      false,
    )
  })

  it('preserves formula-like strings verbatim and empty mood/date for RAW writes', () => {
    for (const payload of ['=SUM(A1:A2)', '+cmd', '-1+2', '@mention']) {
      const tuple = recordToTabRowTuple({
        id: 'id-f',
        type: 'diary',
        date: '2026-12-26',
        time: '12:00',
        body: payload,
        tags: [],
        mood: null,
        updatedAt: SYNCED_AT,
        syncStatus: 'pending',
      })
      expect(tuple).toEqual(['id-f', '2026-12-26 12:00', payload, '', ''])
    }

    const unknownTuple = recordToTabRowTuple({
      id: 'id-u',
      type: 'diary',
      date: '',
      time: '',
      dateUnknown: true,
      body: 'unknown date',
      tags: ['メモ'],
      mood: null,
      updatedAt: SYNCED_AT,
      syncStatus: 'pending',
    })
    expect(unknownTuple).toEqual(['id-u', '', 'unknown date', 'メモ', ''])
  })

  it('parses optional mood and date/time strictly without fake defaults', () => {
    expect(parseOptionalMood('')).toBeNull()
    expect(parseOptionalMood(null)).toBeNull()
    expect(parseOptionalMood('4')).toBe(4)
    expect(parseOptionalMood('最高')).toBe(5)
    expect(parseOptionalMood('unknown')).toBeNull()

    expect(parseOptionalDateTime('')).toEqual({ date: '', time: '', dateUnknown: true })
    expect(parseOptionalDateTime('2026-02-30')).toEqual({
      date: '',
      time: '',
      dateUnknown: true,
    })
    expect(parseOptionalDateTime('2026/12/5 9:05')).toEqual({
      date: '2026-12-05',
      time: '09:05',
      dateUnknown: false,
    })
    expect(parseOptionalDateTime('2026-12-05')).toEqual({
      date: '2026-12-05',
      time: '',
      dateUnknown: false,
    })
  })

  it('normalizes invalid due dates to null', () => {
    expect(normalizeDueDate('2026-12-31')).toBe('2026-12-31')
    expect(normalizeDueDate('2026/1/5')).toBe('2026-01-05')
    expect(normalizeDueDate('2026年12月26日')).toBe('2026-12-26')
    expect(normalizeDueDate('なし')).toBeNull()
    expect(normalizeDueDate('2026-02-30')).toBeNull()
    expect(normalizeDueDate('not-a-date')).toBeNull()
  })

  it('validates SyncRecord including dateUnknown, null mood, and sheet position metadata', () => {
    const validUnknown = validateSyncRecord({
      id: 'u-1',
      type: 'diary',
      date: '',
      time: '',
      dateUnknown: true,
      body: 'memo',
      tags: ['日常'],
      mood: null,
      updatedAt: SYNCED_AT,
      syncStatus: 'pending',
      sheetYear: 2026,
      sheetTab: DIARY_SHEET_TITLE,
      sheetRowNumber: 3,
      missingSheetId: true,
    })
    expect(validUnknown).toMatchObject({
      id: 'u-1',
      dateUnknown: true,
      mood: null,
      sheetYear: 2026,
      sheetTab: DIARY_SHEET_TITLE,
      sheetRowNumber: 3,
      missingSheetId: true,
    })

    expect(
      validateSyncRecord({
        id: 'too-long',
        type: 'diary',
        date: '2026-12-26',
        time: '14:00',
        body: 'a'.repeat(10_001),
        tags: [],
        updatedAt: SYNCED_AT,
        syncStatus: 'pending',
      }),
    ).toBeNull()
  })

  it('aborts pushBatchAndPull with SCHEMA_MISMATCH before any writes when header mismatches', async () => {
    const writeCalls: Array<{ url: string; method: string }> = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (method !== 'GET') {
        writeCalls.push({ url, method })
      }
      if (url.includes('/drive/v3/files') && method === 'GET') {
        if (url.includes('application%2Fvnd.google-apps.folder')) {
          return jsonRes({ files: [{ id: 'folder-1', name: 'SheetLog' }] })
        }
        return jsonRes({ files: [{ id: 'ss-2026', name: 'SheetLog 2026' }] })
      }
      if (url.includes('fields=sheets.properties')) {
        return jsonRes({
          sheets: [
            { properties: { sheetId: 1, title: DIARY_SHEET_TITLE, gridProperties: { rowCount: 100 } } },
            { properties: { sheetId: 2, title: TODO_SHEET_TITLE, gridProperties: { rowCount: 100 } } },
          ],
        })
      }
      if (url.includes('/values/')) {
        // Simulated deleted column in 日記 tab
        return jsonRes({ values: [['ID', '日時', '本文', 'タグ']] })
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`)
    })

    await expect(
      pushBatchAndPull('tok', 2026, [
        {
          id: 'new-1',
          type: 'diary',
          date: '2026-12-26',
          time: '12:00',
          body: 'should not be written',
          tags: [],
          mood: 3,
          updatedAt: SYNCED_AT,
          syncStatus: 'pending',
        },
      ]),
    ).rejects.toMatchObject({
      name: 'SheetsApiError',
      code: 'SCHEMA_MISMATCH',
      status: 409,
    } satisfies Partial<SheetsApiError>)

    expect(writeCalls).toHaveLength(0)
  })

  it('creates both 日記 and ToDo tabs with warning-only protection and RAW headers on new year', async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = []
    let folderCreated = false
    let sheetCreated = false

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      const bodyStr = typeof init?.body === 'string' ? init.body : undefined
      calls.push({ url, method, body: bodyStr })

      if (url.includes('/drive/v3/files') && method === 'GET') {
        if (url.includes('application%2Fvnd.google-apps.folder')) {
          return jsonRes({ files: folderCreated ? [{ id: 'folder-1', name: 'SheetLog' }] : [] })
        }
        return jsonRes({
          files: sheetCreated ? [{ id: 'ss-2027', name: 'SheetLog 2027' }] : [],
        })
      }
      if (url.includes('/drive/v3/files') && method === 'POST') {
        const payload = JSON.parse(bodyStr ?? '{}') as { mimeType?: string }
        if (payload.mimeType === 'application/vnd.google-apps.folder') {
          folderCreated = true
          return jsonRes({ id: 'folder-1', name: 'SheetLog' })
        }
        sheetCreated = true
        return jsonRes({ id: 'ss-2027', name: 'SheetLog 2027' })
      }
      if (url.includes('fields=sheets.properties')) {
        return jsonRes({
          sheets: [{ properties: { sheetId: 10, title: 'Sheet1', gridProperties: { rowCount: 1000 } } }],
        })
      }
      if (url.includes(':batchUpdate') && method === 'POST') {
        const payload = JSON.parse(bodyStr ?? '{}') as { requests?: Array<{ addSheet?: unknown }> }
        if (payload.requests?.some((r) => r.addSheet)) {
          return jsonRes({
            replies: [
              {},
              { addSheet: { properties: { sheetId: 20, title: TODO_SHEET_TITLE, gridProperties: { rowCount: 1000 } } } },
            ],
          })
        }
        return jsonRes({ replies: [] })
      }
      if (url.includes('/values/') && method === 'PUT') {
        return jsonRes({})
      }
      if (url.includes('/values/') && method === 'GET') {
        if (url.includes(encodeURIComponent(`'${DIARY_SHEET_TITLE}'`))) {
          return jsonRes({ values: [[...DIARY_HEADERS]] })
        }
        return jsonRes({ values: [[...TODO_HEADERS]] })
      }
      if (url.includes(':append') && method === 'POST') {
        return jsonRes({})
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`)
    })

    const res = await pushBatchAndPull('tok', 2027, [
      {
        id: 'd-2027-1',
        type: 'diary',
        date: '2027-01-01',
        time: '08:00',
        body: 'あけましておめでとう',
        tags: ['日常'],
        mood: 5,
        updatedAt: SYNCED_AT,
        syncStatus: 'pending',
      },
    ])

    expect(res.year).toBe(2027)
    expect(res.availableYears).toEqual([2027])

    const protectCall = calls.find(
      (c) => c.url.includes(':batchUpdate') && c.body?.includes('addProtectedRange'),
    )
    expect(protectCall?.body).toContain(SHEET_PROTECTION_DESCRIPTION)
    expect(protectCall?.body).toContain('"warningOnly":true')

    const putHeaderCalls = calls.filter((c) => c.method === 'PUT' && c.url.includes('/values/'))
    expect(putHeaderCalls).toHaveLength(2)
    for (const c of putHeaderCalls) {
      expect(c.url).toContain('valueInputOption=RAW')
    }

    const appendCall = calls.find((c) => c.url.includes(':append'))
    expect(appendCall?.url).toContain('valueInputOption=RAW')
  })

  it('updates original empty-ID row (backfilling UUID) and deletes empty-ID row safely', async () => {
    let batchUpdateBody: { valueInputOption?: string; data?: Array<{ range: string; values: unknown[][] }> } | null =
      null
    let deleteBody: { requests?: Array<{ deleteDimension?: { range: { startIndex: number; endIndex: number } } }> } | null =
      null
    let appendCalled = false

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      const bodyStr = typeof init?.body === 'string' ? init.body : undefined

      if (url.includes('/drive/v3/files') && method === 'GET') {
        if (url.includes('application%2Fvnd.google-apps.folder')) {
          return jsonRes({ files: [{ id: 'folder-1', name: 'SheetLog' }] })
        }
        return jsonRes({ files: [{ id: 'ss-2026', name: 'SheetLog 2026' }] })
      }
      if (url.includes('fields=sheets.properties')) {
        return jsonRes({
          sheets: [
            { properties: { sheetId: 1, title: DIARY_SHEET_TITLE, gridProperties: { rowCount: 100 } } },
            { properties: { sheetId: 2, title: TODO_SHEET_TITLE, gridProperties: { rowCount: 100 } } },
          ],
        })
      }
      if (url.includes('/values/') && method === 'GET') {
        if (url.includes(encodeURIComponent(`'${DIARY_SHEET_TITLE}'`))) {
          return jsonRes({
            values: [
              [...DIARY_HEADERS],
              ['', '', '手打ち1', '', ''], // row 2: edit + backfill UUID
              ['', '', '手打ち2', '', ''], // row 3: delete
            ],
          })
        }
        return jsonRes({ values: [[...TODO_HEADERS]] })
      }
      if (url.includes('/values:batchUpdate') && method === 'POST') {
        batchUpdateBody = JSON.parse(bodyStr ?? '{}')
        return jsonRes({})
      }
      if (url.includes(':batchUpdate') && method === 'POST') {
        deleteBody = JSON.parse(bodyStr ?? '{}')
        return jsonRes({})
      }
      if (url.includes(':append')) {
        appendCalled = true
        return jsonRes({})
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`)
    })

    await pushBatchAndPull('tok', 2026, [
      {
        id: 'uuid-filled-1',
        type: 'diary',
        date: '2026-12-26',
        time: '15:00',
        body: '手打ち1（編集後）',
        tags: [],
        mood: 4,
        updatedAt: SYNCED_AT,
        syncStatus: 'pending',
        sheetYear: 2026,
        sheetTab: DIARY_SHEET_TITLE,
        sheetRowNumber: 2,
      },
      {
        id: 'row_2026_diary_3',
        type: 'diary',
        date: '',
        time: '',
        dateUnknown: true,
        body: '手打ち2',
        tags: [],
        mood: null,
        updatedAt: SYNCED_AT,
        syncStatus: 'deleted',
        sheetYear: 2026,
        sheetTab: DIARY_SHEET_TITLE,
        sheetRowNumber: 3,
        missingSheetId: true,
      },
    ])

    expect(appendCalled).toBe(false)
    expect(batchUpdateBody?.valueInputOption).toBe('RAW')
    expect(batchUpdateBody?.data?.[0]).toEqual({
      range: `'${DIARY_SHEET_TITLE}'!A2:E2`,
      majorDimension: 'ROWS',
      values: [['uuid-filled-1', '2026-12-26 15:00', '手打ち1（編集後）', '', 4]],
    })
    expect(deleteBody?.requests?.[0]?.deleteDimension?.range).toMatchObject({
      startIndex: 2,
      endIndex: 3,
    })
  })

  it('loads previous-year incomplete ToDos when includePrevYearTodos is enabled', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes('/drive/v3/files')) {
        if (url.includes('application%2Fvnd.google-apps.folder')) {
          return jsonRes({ files: [{ id: 'folder-1', name: 'SheetLog' }] })
        }
        return jsonRes({
          files: [
            { id: 'ss-2026', name: 'SheetLog 2026' },
            { id: 'ss-2027', name: 'SheetLog 2027' },
          ],
        })
      }
      if (url.includes('fields=sheets.properties')) {
        return jsonRes({
          sheets: [
            { properties: { sheetId: 1, title: DIARY_SHEET_TITLE } },
            { properties: { sheetId: 2, title: TODO_SHEET_TITLE } },
          ],
        })
      }
      if (url.includes('/ss-2026/values/')) {
        return jsonRes({
          values: [
            [...TODO_HEADERS],
            ['old-open', '2026-12-30 18:00', '年越し残タスク', '', '未完了', '2027-01-05', '高'],
            ['old-done', '2026-12-29 18:00', '完了済み', '', '完了', '', ''],
          ],
        })
      }
      if (url.includes(encodeURIComponent(`'${DIARY_SHEET_TITLE}'`))) {
        return jsonRes({ values: [[...DIARY_HEADERS]] })
      }
      return jsonRes({ values: [[...TODO_HEADERS]] })
    })

    const res = await pullYear('tok', 2027, { includePrevYearTodos: true })
    expect(res.availableYears).toEqual([2026, 2027])
    expect(res.prevYear).toBe(2026)
    expect(res.prevYearIncompleteTodos).toHaveLength(1)
    expect(res.prevYearIncompleteTodos?.[0]).toMatchObject({
      id: 'old-open',
      body: '年越し残タスク',
      status: '未完了',
      sheetYear: 2026,
      sheetTab: TODO_SHEET_TITLE,
    })
  })

  it('refuses to overwrite shifted empty-ID row when originalBody mismatches', async () => {
    let updateCalled = false
    let appendCalled = false

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (url.includes('/drive/v3/files') && method === 'GET') {
        if (url.includes('application%2Fvnd.google-apps.folder')) {
          return jsonRes({ files: [{ id: 'folder-1', name: 'SheetLog' }] })
        }
        return jsonRes({ files: [{ id: 'ss-2026', name: 'SheetLog 2026' }] })
      }
      if (url.includes('fields=sheets.properties')) {
        return jsonRes({
          sheets: [
            { properties: { sheetId: 1, title: DIARY_SHEET_TITLE, gridProperties: { rowCount: 100 } } },
            { properties: { sheetId: 2, title: TODO_SHEET_TITLE, gridProperties: { rowCount: 100 } } },
          ],
        })
      }
      if (url.includes('/values/') && method === 'GET') {
        if (url.includes(encodeURIComponent(`'${DIARY_SHEET_TITLE}'`))) {
          return jsonRes({
            values: [
              [...DIARY_HEADERS],
              ['', '', '別端末が上に挿入した行', '', ''],
            ],
          })
        }
        return jsonRes({ values: [[...TODO_HEADERS]] })
      }
      if (url.includes('/values:batchUpdate')) {
        updateCalled = true
        return jsonRes({})
      }
      if (url.includes(':append')) {
        appendCalled = true
        return jsonRes({})
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`)
    })

    await pushBatchAndPull('tok', 2026, [
      {
        id: 'uuid-new',
        type: 'diary',
        date: '2026-12-26',
        time: '12:00',
        body: '編集後',
        tags: [],
        mood: 4,
        updatedAt: SYNCED_AT,
        syncStatus: 'pending',
        sheetYear: 2026,
        sheetTab: DIARY_SHEET_TITLE,
        sheetRowNumber: 2,
        originalBody: '元の手打ち本文',
      },
    ])

    expect(updateCalled).toBe(false)
    expect(appendCalled).toBe(true)
  })

  it('reports hasLegacyTabs when legacy SheetLog tab exists', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes('/drive/v3/files')) {
        if (url.includes('application%2Fvnd.google-apps.folder')) {
          return jsonRes({ files: [{ id: 'folder-1', name: 'SheetLog' }] })
        }
        return jsonRes({ files: [{ id: 'ss-2026', name: 'SheetLog 2026' }] })
      }
      if (url.includes('fields=sheets.properties')) {
        return jsonRes({
          sheets: [{ properties: { sheetId: 1, title: 'SheetLog' } }],
        })
      }
      throw new Error(`Unexpected fetch: ${url}`)
    })

    const res = await pullYear('tok', 2026)
    expect(res.hasLegacyTabs).toBe(true)
    expect(res.records).toEqual([])
  })
})
