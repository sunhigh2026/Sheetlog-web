import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DIARY_HEADERS,
  DIARY_SHEET_TITLE,
  SHEET_PROTECTION_DESCRIPTION,
  TODO_HEADERS,
  TODO_SHEET_TITLE,
  buildHeaderIndex,
  detectTabSchemaLang,
  diaryFromRow,
  normalizeDueDate,
  parseOptionalDateTime,
  parseOptionalMood,
  recordToRow,
  todoFromRow,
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
          return jsonRes({ files: [{ id: 'folder-1', name: 'Logpia' }] })
        }
        return jsonRes({ files: [{ id: 'ss-2026', name: 'Logpia 2026' }] })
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

  it('creates 日記-only tab with initial formatting, warning-only protection, and RAW header on new year', async () => {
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
          return jsonRes({ files: folderCreated ? [{ id: 'folder-1', name: 'Logpia' }] : [] })
        }
        return jsonRes({
          files: sheetCreated ? [{ id: 'ss-2027', name: 'Logpia 2027' }] : [],
        })
      }
      if (url.includes('/drive/v3/files') && method === 'POST') {
        const payload = JSON.parse(bodyStr ?? '{}') as { mimeType?: string }
        if (payload.mimeType === 'application/vnd.google-apps.folder') {
          folderCreated = true
          return jsonRes({ id: 'folder-1', name: 'Logpia' })
        }
        sheetCreated = true
        return jsonRes({ id: 'ss-2027', name: 'Logpia 2027' })
      }
      if (url.includes('fields=sheets.properties')) {
        return jsonRes({
          sheets: [{ properties: { sheetId: 10, title: 'Sheet1', gridProperties: { rowCount: 1000 } } }],
        })
      }
      if (url.includes(':batchUpdate') && method === 'POST') {
        return jsonRes({ replies: [] })
      }
      if (url.includes('/values/') && method === 'PUT') {
        return jsonRes({})
      }
      if (url.includes('/values/') && method === 'GET') {
        return jsonRes({ values: [[...DIARY_HEADERS]] })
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

    const formatCall = calls.find(
      (c) => c.url.includes(':batchUpdate') && c.body?.includes('addProtectedRange'),
    )
    expect(formatCall?.body).toContain(SHEET_PROTECTION_DESCRIPTION)
    expect(formatCall?.body).toContain('"warningOnly":true')
    expect(formatCall?.body).toContain('"frozenRowCount":1')
    expect(formatCall?.body).toContain('"hiddenByUser":true')
    expect(formatCall?.body).toContain('"wrapStrategy":"WRAP"')
    expect(formatCall?.body).toContain('"bold":true')
    expect(formatCall?.body).not.toContain('"addSheet"')

    const putHeaderCalls = calls.filter(
      (c) =>
        c.method === 'PUT' &&
        c.url.includes('/values/') &&
        c.url.includes(encodeURIComponent('!A1:E1')),
    )
    expect(putHeaderCalls).toHaveLength(1)
    expect(putHeaderCalls[0].url).toContain('valueInputOption=RAW')
    expect(putHeaderCalls[0].url).toContain(encodeURIComponent(`'${DIARY_SHEET_TITLE}'`))

    const putRowCall = calls.find(
      (c) =>
        c.method === 'PUT' &&
        c.url.includes('/values/') &&
        c.url.includes(encodeURIComponent('!A2:E2')),
    )
    expect(putRowCall?.url).toContain('valueInputOption=RAW')
    expect(putRowCall?.body).toContain('あけましておめでとう')
    expect(calls.some((c) => c.url.includes(':append'))).toBe(false)
  })

  it('creates Logpia ToDo file and migrates existing ToDo rows from Logpia YYYY deduplicating by ID', async () => {
    const appendBodies: Array<{ url: string; body: { values?: unknown[][] } }> = []
    let todoFileCreated = false

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      const bodyStr = typeof init?.body === 'string' ? init.body : undefined

      if (url.includes('/drive/v3/files') && method === 'GET') {
        if (url.includes('application%2Fvnd.google-apps.folder')) {
          return jsonRes({ files: [{ id: 'folder-1', name: 'Logpia' }] })
        }
        return jsonRes({
          files: todoFileCreated
            ? [
                { id: 'ss-2026', name: 'Logpia 2026' },
                { id: 'ss-todo', name: 'Logpia ToDo' },
              ]
            : [{ id: 'ss-2026', name: 'Logpia 2026' }],
        })
      }
      if (url.includes('/drive/v3/files') && method === 'POST') {
        todoFileCreated = true
        return jsonRes({ id: 'ss-todo', name: 'Logpia ToDo' })
      }
      if (url.includes('/ss-todo?fields=sheets.properties')) {
        return jsonRes({
          sheets: [{ properties: { sheetId: 1, title: 'Sheet1', gridProperties: { rowCount: 1000 } } }],
        })
      }
      if (url.includes('/ss-2026?fields=sheets.properties')) {
        return jsonRes({
          sheets: [
            { properties: { sheetId: 1, title: DIARY_SHEET_TITLE, gridProperties: { rowCount: 1000 } } },
            { properties: { sheetId: 2, title: TODO_SHEET_TITLE, gridProperties: { rowCount: 1000 } } },
          ],
        })
      }
      if (url.includes(':batchUpdate') && method === 'POST') {
        return jsonRes({ replies: [] })
      }
      if (url.includes('/values/') && method === 'PUT') {
        if (!url.includes(encodeURIComponent('!A1:I1'))) {
          appendBodies.push({
            url,
            body: JSON.parse(bodyStr ?? '{}') as { values?: unknown[][] },
          })
        }
        return jsonRes({})
      }
      if (url.includes('/ss-2026/values/') && method === 'GET') {
        if (url.includes(encodeURIComponent(`'${TODO_SHEET_TITLE}'`))) {
          return jsonRes({
            values: [
              [...TODO_HEADERS],
              ['legacy-1', '2026-12-01 09:00', '移行タスク1', '仕事', '未完了', '', '高'],
              ['legacy-1', '2026-12-01 09:00', '重複タスク', '仕事', '未完了', '', '高'],
              ['legacy-2', '2026-12-02 10:00', '移行タスク2', '', '完了', '', ''],
            ],
          })
        }
        return jsonRes({ values: [[...DIARY_HEADERS]] })
      }
      if (url.includes('/ss-todo/values/') && method === 'GET') {
        return jsonRes({ values: [[...TODO_HEADERS]] })
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`)
    })

    const res = await pushBatchAndPull('tok', 2026, [
      {
        id: 't-new-1',
        type: 'todo',
        date: '2026-12-27',
        time: '12:00',
        body: '新しいタスク',
        tags: ['日常'],
        status: '未完了',
        dueDate: null,
        priority: 'medium',
        updatedAt: SYNCED_AT,
        syncStatus: 'pending',
      },
    ])

    expect(res.todoSpreadsheetId).toBe('ss-todo')
    expect(res.todoSpreadsheetUrl).toBe('https://docs.google.com/spreadsheets/d/ss-todo/edit')
    expect(appendBodies).toHaveLength(2)
    expect(appendBodies[0].url).toContain('/ss-todo/')
    expect(appendBodies[0].url).toContain('valueInputOption=RAW')
    // Duplicate legacy-1 deduplicated during migration
    expect(appendBodies[0].body.values).toHaveLength(2)
    expect(appendBodies[0].body.values?.[0]?.[0]).toBe('legacy-1')
    expect(appendBodies[0].body.values?.[1]?.[0]).toBe('legacy-2')
    // New task appended after migration
    expect(appendBodies[1].body.values?.[0]?.[0]).toBe('t-new-1')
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
          return jsonRes({ files: [{ id: 'folder-1', name: 'Logpia' }] })
        }
        return jsonRes({ files: [{ id: 'ss-2026', name: 'Logpia 2026' }] })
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
          return jsonRes({ files: [{ id: 'folder-1', name: 'Logpia' }] })
        }
        return jsonRes({
          files: [
            { id: 'ss-2026', name: 'Logpia 2026' },
            { id: 'ss-2027', name: 'Logpia 2027' },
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
          return jsonRes({ files: [{ id: 'folder-1', name: 'Logpia' }] })
        }
        return jsonRes({ files: [{ id: 'ss-2026', name: 'Logpia 2026' }] })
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
      if (url.includes(':batchUpdate') && method === 'POST') {
        return jsonRes({})
      }
      if (url.includes('/values/') && method === 'PUT') {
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
          return jsonRes({ files: [{ id: 'folder-1', name: 'Logpia' }] })
        }
        return jsonRes({ files: [{ id: 'ss-2026', name: 'Logpia 2026' }] })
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

  it('round-trips 日記 and ToDo records through recordToRow -> fromRow without column drift', () => {
    const diaryInput = {
      id: 'rt-diary-1',
      type: 'diary' as const,
      date: '2026-12-27',
      time: '10:30',
      body: 'テスト本文',
      tags: ['日常'],
      mood: 4 as const,
      dueDate: null,
      priority: null,
      updatedAt: SYNCED_AT,
      syncStatus: 'pending' as const,
    }
    const diaryRow = recordToRow(diaryInput)
    expect(diaryRow).toEqual(['rt-diary-1', '2026-12-27 10:30', 'テスト本文', '日常', 4])

    const diaryHeaderIndex = buildHeaderIndex([...DIARY_HEADERS], DIARY_HEADERS)
    const diaryParsed = diaryFromRow(diaryRow, diaryHeaderIndex, 2026, 2, SYNCED_AT)
    expect(diaryParsed).toMatchObject({
      id: 'rt-diary-1',
      type: 'diary',
      date: '2026-12-27',
      time: '10:30',
      body: 'テスト本文',
      tags: ['日常'],
      mood: 4,
    })

    const todoInput = {
      id: 'rt-todo-1',
      type: 'todo' as const,
      date: '2026-12-27',
      time: '11:00',
      body: 'テストToDo',
      tags: ['仕事'],
      status: '未完了' as const,
      dueDate: '2026-12-31',
      priority: 'high' as const,
      updatedAt: SYNCED_AT,
      syncStatus: 'pending' as const,
    }
    const todoRow = recordToRow(todoInput)
    expect(todoRow).toEqual([
      'rt-todo-1',
      '2026-12-27 11:00',
      'テストToDo',
      '仕事',
      '未完了',
      '2026-12-31',
      '高',
      '',
      '',
    ])

    const todoHeaderIndex = buildHeaderIndex([...TODO_HEADERS], TODO_HEADERS)
    const todoParsed = todoFromRow(todoRow, todoHeaderIndex, 2026, 2, SYNCED_AT)
    expect(todoParsed).toMatchObject({
      id: 'rt-todo-1',
      type: 'todo',
      date: '2026-12-27',
      time: '11:00',
      body: 'テストToDo',
      tags: ['仕事'],
      status: '未完了',
      dueDate: '2026-12-31',
      priority: 'high',
      completedAt: null,
      repeat: null,
    })

    // Legacy 7-column row remains safely readable without errors
    const legacyRow = todoRow.slice(0, 7)
    const legacyHeaderIndex = buildHeaderIndex(
      ['ID', '作成日時', '本文', 'タグ', '状態', '期限', '優先度'],
      TODO_HEADERS,
    )
    expect(todoFromRow(legacyRow, legacyHeaderIndex, 2026, 2, SYNCED_AT)).toMatchObject({
      id: 'rt-todo-1',
      completedAt: null,
      repeat: null,
    })
  })

  it('writes new rows strictly starting at column A even when existing rows have empty IDs', async () => {
    const putCalls: Array<{ url: string; body: { range?: string; values?: unknown[][] } }> = []
    const batchBodies: Array<{ requests?: Array<Record<string, unknown>> }> = []

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      const bodyStr = typeof init?.body === 'string' ? init.body : undefined

      if (url.includes('/drive/v3/files') && method === 'GET') {
        if (url.includes('application%2Fvnd.google-apps.folder')) {
          return jsonRes({ files: [{ id: 'folder-1', name: 'Logpia' }] })
        }
        return jsonRes({ files: [{ id: 'ss-2026', name: 'Logpia 2026' }] })
      }
      if (url.includes('fields=sheets.properties')) {
        return jsonRes({
          sheets: [
            { properties: { sheetId: 1, title: DIARY_SHEET_TITLE, gridProperties: { rowCount: 1000 } } },
          ],
        })
      }
      if (url.includes('/values/') && method === 'GET') {
        return jsonRes({
          values: [
            [...DIARY_HEADERS],
            ['', '2026-12-26 09:00', '手打ち行（ID空欄）', '', ''],
          ],
        })
      }
      if (url.includes(':batchUpdate') && method === 'POST') {
        batchBodies.push(
          JSON.parse(bodyStr ?? '{}') as { requests?: Array<Record<string, unknown>> },
        )
        return jsonRes({})
      }
      if (url.includes('/values/') && method === 'PUT') {
        putCalls.push({
          url,
          body: JSON.parse(bodyStr ?? '{}') as { range?: string; values?: unknown[][] },
        })
        return jsonRes({})
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`)
    })

    await pushBatchAndPull('tok', 2026, [
      {
        id: 'd-new-after-manual',
        type: 'diary',
        date: '2026-12-27',
        time: '12:00',
        body: '新しい本文',
        tags: ['日常'],
        mood: 4,
        updatedAt: SYNCED_AT,
        syncStatus: 'pending',
      },
    ])

    expect(batchBodies).toHaveLength(1)
    expect(batchBodies[0].requests?.[0]).toEqual({
      insertDimension: {
        range: { sheetId: 1, dimension: 'ROWS', startIndex: 2, endIndex: 3 },
        inheritFromBefore: true,
      },
    })
    expect(putCalls).toHaveLength(1)
    expect(putCalls[0].url).toContain('valueInputOption=RAW')
    expect(putCalls[0].url).toContain(encodeURIComponent('!A3:E3'))
    expect(putCalls[0].body.values).toEqual([
      ['d-new-after-manual', '2026-12-27 12:00', '新しい本文', '日常', 4],
    ])
  })

  it('expands sheet rowCount via appendDimension before writing past grid limit', async () => {
    const ops: string[] = []
    const batchBodies: Array<{ requests?: Array<Record<string, unknown>> }> = []

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      const bodyStr = typeof init?.body === 'string' ? init.body : undefined

      if (url.includes('/drive/v3/files') && method === 'GET') {
        if (url.includes('application%2Fvnd.google-apps.folder')) {
          return jsonRes({ files: [{ id: 'folder-1', name: 'Logpia' }] })
        }
        return jsonRes({ files: [{ id: 'ss-2026', name: 'Logpia 2026' }] })
      }
      if (url.includes('fields=sheets.properties')) {
        return jsonRes({
          sheets: [
            { properties: { sheetId: 7, title: DIARY_SHEET_TITLE, gridProperties: { rowCount: 2 } } },
          ],
        })
      }
      if (url.includes('/values/') && method === 'GET') {
        return jsonRes({
          values: [
            [...DIARY_HEADERS],
            ['existing-1', '2026-12-26 09:00', '既存行', '', '3'],
          ],
        })
      }
      if (url.includes(':batchUpdate') && method === 'POST') {
        ops.push('batchUpdate')
        batchBodies.push(
          JSON.parse(bodyStr ?? '{}') as { requests?: Array<Record<string, unknown>> },
        )
        return jsonRes({})
      }
      if (url.includes('/values/') && method === 'PUT') {
        ops.push(`PUT:${url.includes(encodeURIComponent('!A3:E3')) ? 'A3:E3' : 'other'}`)
        return jsonRes({})
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`)
    })

    await pushBatchAndPull('tok', 2026, [
      {
        id: 'd-over-limit',
        type: 'diary',
        date: '2026-12-27',
        time: '12:00',
        body: '上限超えテスト',
        tags: [],
        mood: 4,
        updatedAt: SYNCED_AT,
        syncStatus: 'pending',
      },
    ])

    expect(ops).toEqual(['batchUpdate', 'PUT:A3:E3'])
    expect(batchBodies[0].requests?.[0]).toEqual({
      appendDimension: { sheetId: 7, dimension: 'ROWS', length: 100 },
    })
  })

  it('ignores unlabelled H/I columns on legacy 7-column ToDo sheets and auto-backfills headers on first write', async () => {
    const legacyHeader = ['ID', '作成日時', '本文', 'タグ', '状態', '期限', '優先度']
    const strayHeaderIndex = buildHeaderIndex(legacyHeader, TODO_HEADERS)
    const parsedLegacy = todoFromRow(
      ['legacy-hi', '2026-12-20 09:00', '既存タスク', '', '完了', '', '', '2026-12-21 10:00', '毎日'],
      strayHeaderIndex,
      2026,
      2,
      SYNCED_AT,
    )
    expect(parsedLegacy).toMatchObject({
      id: 'legacy-hi',
      completedAt: null,
      repeat: null,
    })

    const putCalls: Array<{ url: string; body: { values?: unknown[][] } }> = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      const method = (init?.method ?? 'GET').toUpperCase()
      const bodyStr = typeof init?.body === 'string' ? init.body : undefined

      if (url.includes('/drive/v3/files') && method === 'GET') {
        if (url.includes('application%2Fvnd.google-apps.folder')) {
          return jsonRes({ files: [{ id: 'folder-1', name: 'Logpia' }] })
        }
        return jsonRes({
          files: [
            { id: 'ss-2026', name: 'Logpia 2026' },
            { id: 'ss-todo', name: 'Logpia ToDo' },
          ],
        })
      }
      if (url.includes('/ss-2026') && url.includes('fields=sheets.properties')) {
        return jsonRes({
          sheets: [{ properties: { sheetId: 1, title: DIARY_SHEET_TITLE, gridProperties: { rowCount: 1000 } } }],
        })
      }
      if (url.includes('/ss-todo') && url.includes('fields=sheets.properties')) {
        return jsonRes({
          sheets: [{ properties: { sheetId: 2, title: TODO_SHEET_TITLE, gridProperties: { rowCount: 1000 } } }],
        })
      }
      if (url.includes('/ss-2026/values/') && method === 'GET') {
        return jsonRes({ values: [[...DIARY_HEADERS]] })
      }
      if (url.includes('/ss-todo/values/') && method === 'GET') {
        return jsonRes({
          values: [
            legacyHeader,
            ['old-1', '2026-12-01 09:00', '旧タスク', '仕事', '未完了', '', '中'],
          ],
        })
      }
      if (url.includes(':batchUpdate') && method === 'POST') {
        return jsonRes({ replies: [] })
      }
      if (url.includes('/values/') && method === 'PUT') {
        putCalls.push({
          url,
          body: JSON.parse(bodyStr ?? '{}') as { values?: unknown[][] },
        })
        return jsonRes({})
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`)
    })

    await pushBatchAndPull('tok', 2026, [
      {
        id: 'new-repeat-1',
        type: 'todo',
        date: '2026-12-31',
        time: '08:00',
        body: '朝のストレッチ',
        tags: ['健康'],
        status: '未完了',
        dueDate: '2026-12-31',
        priority: null,
        completedAt: null,
        repeat: 'daily',
        updatedAt: SYNCED_AT,
        syncStatus: 'pending',
      },
    ])

    expect(putCalls.length).toBeGreaterThanOrEqual(2)
    expect(putCalls[0].url).toContain(encodeURIComponent('!A1:I1'))
    expect(putCalls[0].url).toContain('valueInputOption=RAW')
    expect(putCalls[0].body.values?.[0]).toEqual([...TODO_HEADERS])
    expect(putCalls[1].url).toContain(encodeURIComponent('!A3:I3'))
    expect(putCalls[1].body.values?.[0]?.[0]).toBe('new-repeat-1')
    expect(putCalls[1].body.values?.[0]?.[8]).toBe('毎日')
  })

  it('ignores 3 unknown right-hand extension columns in headers, reads, updates, and appends (forward compatibility)', async () => {
    // Prefix match accepts 3 extra columns on the right (JA & EN)
    const diaryWithExtras = [...DIARY_HEADERS, '写真', '天気', '歩数']
    const diaryEnWithExtras = ['ID', 'DateTime', 'Body', 'Tags', 'Mood', 'PhotoURL', 'GPS', 'Steps']
    const todoWithExtras = [...TODO_HEADERS, '写真URL', '位置情報', 'カスタム']
    const todoEnWithExtras = [
      'ID',
      'CreatedAt',
      'Body',
      'Tags',
      'Status',
      'DueDate',
      'Priority',
      'CompletedAt',
      'Repeat',
      'PhotoURL',
      'GPS',
      'Custom',
    ]

    expect(detectTabSchemaLang(DIARY_SHEET_TITLE, diaryWithExtras)).toBe('ja')
    expect(detectTabSchemaLang('Diary', diaryEnWithExtras)).toBe('en')
    expect(detectTabSchemaLang(TODO_SHEET_TITLE, todoWithExtras)).toBe('ja')
    expect(detectTabSchemaLang(TODO_SHEET_TITLE, todoEnWithExtras)).toBe('en')

    // Reject column inserted inside required columns or renamed required column
    expect(
      detectTabSchemaLang(DIARY_SHEET_TITLE, ['ID', '日時', '写真', '本文', 'タグ', '気分']),
    ).toBeNull()
    expect(
      detectTabSchemaLang(TODO_SHEET_TITLE, ['ID', '作成日時', '内容', 'タグ', '状態', '期限', '優先度', '完了日時', '繰り返し']),
    ).toBeNull()

    // Parsing ignores right-hand extra cell values without column drift
    const parsedDiary = parseDiarySheetRows(
      [
        diaryWithExtras,
        ['d-fw-1', '2026-12-30 09:00', '散歩した', '健康', '4', 'https://example.com/p.jpg', '35.68,139.76', '8200'],
      ],
      2026,
      SYNCED_AT,
    )
    expect(parsedDiary[0]).toMatchObject({
      id: 'd-fw-1',
      body: '散歩した',
      tags: ['健康'],
      mood: 4,
    })

    const parsedTodo = parseTodoSheetRows(
      [
        todoWithExtras,
        ['t-fw-1', '2026-12-30 10:00', '牛乳を買う', '買い物', '未完了', '2026-12-31', '中', '', '毎週', 'https://example.com/t.jpg', '35.68,139.76', 'extra'],
      ],
      2026,
      SYNCED_AT,
    )
    expect(parsedTodo[0]).toMatchObject({
      id: 't-fw-1',
      body: '牛乳を買う',
      status: '未完了',
      dueDate: '2026-12-31',
      priority: 'medium',
      completedAt: null,
      repeat: 'weekly',
    })

    // End-to-end pushBatchAndPull: verify read/update/append ranges strictly stop at E (Diary) and I (ToDo)
    const getRanges: string[] = []
    const batchUpdateBodies: Array<{
      valueInputOption?: string
      data?: Array<{ range: string; values: unknown[][] }>
    }> = []
    const putCalls: Array<{ url: string; body: { range?: string; values?: unknown[][] } }> = []

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      const method = (init?.method ?? 'GET').toUpperCase()
      const bodyStr = typeof init?.body === 'string' ? init.body : undefined

      if (url.includes('/drive/v3/files') && method === 'GET') {
        if (url.includes('application%2Fvnd.google-apps.folder')) {
          return jsonRes({ files: [{ id: 'folder-1', name: 'Logpia' }] })
        }
        return jsonRes({
          files: [
            { id: 'ss-2026', name: 'Logpia 2026' },
            { id: 'ss-todo', name: 'Logpia ToDo' },
          ],
        })
      }
      if (url.includes('/ss-2026') && url.includes('fields=sheets.properties')) {
        return jsonRes({
          sheets: [{ properties: { sheetId: 1, title: DIARY_SHEET_TITLE, gridProperties: { rowCount: 1000 } } }],
        })
      }
      if (url.includes('/ss-todo') && url.includes('fields=sheets.properties')) {
        return jsonRes({
          sheets: [{ properties: { sheetId: 2, title: TODO_SHEET_TITLE, gridProperties: { rowCount: 1000 } } }],
        })
      }
      if (url.includes('/values/') && method === 'GET') {
        getRanges.push(decodeURIComponent(url))
        if (url.includes('/ss-todo/')) {
          return jsonRes({
            values: [
              todoWithExtras,
              ['t-fw-1', '2026-12-30 10:00', '牛乳を買う', '買い物', '未完了', '2026-12-31', '中', '', '毎週', 'https://example.com/t.jpg', '35.68,139.76', 'extra'],
            ],
          })
        }
        return jsonRes({
          values: [
            diaryWithExtras,
            ['d-fw-1', '2026-12-30 09:00', '散歩した', '健康', '4', 'https://example.com/p.jpg', '35.68,139.76', '8200'],
          ],
        })
      }
      if (url.includes('/values:batchUpdate') && method === 'POST') {
        batchUpdateBodies.push(JSON.parse(bodyStr ?? '{}'))
        return jsonRes({})
      }
      if (url.includes(':batchUpdate') && method === 'POST') {
        return jsonRes({ replies: [] })
      }
      if (url.includes('/values/') && method === 'PUT') {
        putCalls.push({
          url: decodeURIComponent(url),
          body: JSON.parse(bodyStr ?? '{}'),
        })
        return jsonRes({})
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`)
    })

    await pushBatchAndPull('tok', 2026, [
      {
        id: 'd-fw-1',
        type: 'diary',
        date: '2026-12-30',
        time: '09:00',
        body: '散歩した（編集済み）',
        tags: ['健康'],
        mood: 5,
        updatedAt: SYNCED_AT,
        syncStatus: 'pending',
      },
      {
        id: 'd-fw-new',
        type: 'diary',
        date: '2026-12-31',
        time: '08:00',
        body: '大晦日の朝',
        tags: [],
        mood: 4,
        updatedAt: SYNCED_AT,
        syncStatus: 'pending',
      },
      {
        id: 't-fw-1',
        type: 'todo',
        date: '2026-12-30',
        time: '10:00',
        body: '牛乳を買う',
        tags: ['買い物'],
        status: '完了',
        dueDate: '2026-12-31',
        priority: 'medium',
        completedAt: '2026-12-30 18:00',
        repeat: 'weekly',
        updatedAt: SYNCED_AT,
        syncStatus: 'pending',
      },
    ])

    // Reads stay strictly bounded to A1:E and A1:I
    expect(getRanges.some((r) => r.includes("'日記'!A1:E"))).toBe(true)
    expect(getRanges.some((r) => r.includes("'ToDo'!A1:I"))).toBe(true)

    // Updates use RAW and strictly stop at E (Diary) and I (ToDo)
    expect(batchUpdateBodies).toHaveLength(2)
    expect(batchUpdateBodies[0].valueInputOption).toBe('RAW')
    expect(batchUpdateBodies[0].data?.[0].range).toBe("'日記'!A2:E2")
    expect(batchUpdateBodies[0].data?.[0].values[0]).toHaveLength(5)
    expect(batchUpdateBodies[1].valueInputOption).toBe('RAW')
    expect(batchUpdateBodies[1].data?.[0].range).toBe("'ToDo'!A2:I2")
    expect(batchUpdateBodies[1].data?.[0].values[0]).toHaveLength(9)

    // New appends use RAW and strictly stop at E (Diary)
    expect(putCalls).toHaveLength(1)
    expect(putCalls[0].url).toContain('valueInputOption=RAW')
    expect(putCalls[0].url).toContain("'日記'!A3:E3")
    expect(putCalls[0].body.values?.[0]).toHaveLength(5)
  })
})
