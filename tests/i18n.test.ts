import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DIARY_HEADERS,
  DIARY_HEADERS_EN,
  DIARY_SHEET_TITLE,
  DIARY_SHEET_TITLE_EN,
  TODO_HEADERS,
  TODO_HEADERS_EN,
  TODO_SHEET_TITLE,
  buildHeaderIndex,
  detectTabSchemaLang,
  diaryFromRow,
  recordToRow,
  todoFromRow,
  validateSyncRecord,
  validateTabHeader,
  type SyncRecord,
} from '../shared/sync'
import { parseLangParam, resolveInitialLang, saveStoredLang } from '../src/i18n/I18nContext'
import { parseDiarySheetRows, parseTodoSheetRows, recordToTabRowTuple } from '../worker/sheets'

describe('i18n language resolution', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('parseLangParam accepts ja/en case-insensitively and rejects others', () => {
    expect(parseLangParam('en')).toBe('en')
    expect(parseLangParam('JA')).toBe('ja')
    expect(parseLangParam(' en ')).toBe('en')
    expect(parseLangParam('fr')).toBeNull()
    expect(parseLangParam('')).toBeNull()
    expect(parseLangParam(null)).toBeNull()
  })

  it('resolves language with priority: ?lang= > localStorage > navigator.language', () => {
    const store = new Map<string, string>()
    const localStorageMock = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v)
      },
      removeItem: (k: string) => {
        store.delete(k)
      },
    }

    // 1. Browser language non-Japanese -> en
    vi.stubGlobal('window', {
      location: { search: '' },
      localStorage: localStorageMock,
      navigator: { language: 'en-US' },
    })
    expect(resolveInitialLang()).toBe('en')

    // 2. Browser language Japanese -> ja
    vi.stubGlobal('window', {
      location: { search: '' },
      localStorage: localStorageMock,
      navigator: { language: 'ja-JP' },
    })
    expect(resolveInitialLang()).toBe('ja')

    // 3. localStorage overrides navigator.language
    saveStoredLang('en')
    expect(resolveInitialLang()).toBe('en')

    // 4. ?lang=ja overrides localStorage and persists to localStorage
    vi.stubGlobal('window', {
      location: { search: '?lang=ja' },
      localStorage: localStorageMock,
      navigator: { language: 'en-US' },
    })
    expect(resolveInitialLang()).toBe('ja')
    expect(store.get('logpia_lang')).toBe('ja')
  })
})

describe('bilingual Google Sheets schema compatibility', () => {
  const SYNCED_AT = '2026-12-28T12:00:00.000Z'

  it('detects JA and EN headers cleanly for both 日記/Diary and ToDo tabs', () => {
    expect(detectTabSchemaLang(DIARY_SHEET_TITLE, [...DIARY_HEADERS])).toBe('ja')
    expect(detectTabSchemaLang(DIARY_SHEET_TITLE_EN, [...DIARY_HEADERS_EN])).toBe('en')
    expect(detectTabSchemaLang(TODO_SHEET_TITLE, [...TODO_HEADERS])).toBe('ja')
    expect(detectTabSchemaLang(TODO_SHEET_TITLE, [...TODO_HEADERS_EN])).toBe('en')

    expect(validateTabHeader([...DIARY_HEADERS], DIARY_HEADERS)).toBe(true)
    expect(validateTabHeader([...DIARY_HEADERS_EN], DIARY_HEADERS_EN)).toBe(true)
    expect(validateTabHeader([...TODO_HEADERS], TODO_HEADERS)).toBe(true)
    expect(validateTabHeader([...TODO_HEADERS_EN], TODO_HEADERS_EN)).toBe(true)
  })

  it('round-trips JA diary and ToDo rows without data drift', () => {
    const diaryRecord: SyncRecord = {
      id: 'd-ja-1',
      type: 'diary',
      date: '2026-12-28',
      time: '09:15',
      mood: 4,
      tags: ['仕事', '学び'],
      body: 'テスト本文',
      updatedAt: SYNCED_AT,
      syncStatus: 'pending',
    }
    const jaDiaryRow = recordToRow(diaryRecord, 'ja')
    expect(jaDiaryRow).toEqual(['d-ja-1', '2026-12-28 09:15', 'テスト本文', '仕事,学び', 4])
    const parsedDiary = diaryFromRow(
      jaDiaryRow,
      buildHeaderIndex([...DIARY_HEADERS], DIARY_HEADERS),
      2026,
      2,
      SYNCED_AT,
      DIARY_SHEET_TITLE,
    )
    expect(parsedDiary).toMatchObject({
      id: 'd-ja-1',
      date: '2026-12-28',
      time: '09:15',
      body: 'テスト本文',
      tags: ['仕事', '学び'],
      mood: 4,
      sheetTab: DIARY_SHEET_TITLE,
    })

    const todoRecord: SyncRecord = {
      id: 't-ja-1',
      type: 'todo',
      date: '2026-12-28',
      time: '10:00',
      status: '未完了',
      priority: 'high',
      dueDate: '2026-12-30',
      tags: ['仕事'],
      body: 'テストToDo',
      updatedAt: SYNCED_AT,
      syncStatus: 'pending',
    }
    const jaTodoRow = recordToTabRowTuple(todoRecord, 'ja')
    expect(jaTodoRow).toEqual([
      't-ja-1',
      '2026-12-28 10:00',
      'テストToDo',
      '仕事',
      '未完了',
      '2026-12-30',
      '高',
      '',
      '',
    ])
    const parsedTodo = todoFromRow(
      jaTodoRow,
      buildHeaderIndex([...TODO_HEADERS], TODO_HEADERS),
      2026,
      2,
      SYNCED_AT,
    )
    expect(parsedTodo).toMatchObject({
      id: 't-ja-1',
      body: 'テストToDo',
      tags: ['仕事'],
      status: '未完了',
      dueDate: '2026-12-30',
      priority: 'high',
      completedAt: null,
      repeat: null,
    })
  })

  it('round-trips EN diary and ToDo rows using English status/priority labels', () => {
    const diaryRecord: SyncRecord = {
      id: 'd-en-1',
      type: 'diary',
      date: '2026-12-28',
      time: '08:30',
      mood: null,
      tags: ['work', 'daily'],
      body: 'Quiet morning walk',
      updatedAt: SYNCED_AT,
      syncStatus: 'pending',
      sheetTab: DIARY_SHEET_TITLE_EN,
    }
    expect(validateSyncRecord(diaryRecord)).not.toBeNull()

    const enDiaryRow = recordToTabRowTuple(diaryRecord, 'en')
    expect(enDiaryRow).toEqual(['d-en-1', '2026-12-28 08:30', 'Quiet morning walk', 'work,daily', ''])
    const parsedDiaryList = parseDiarySheetRows(
      [[...DIARY_HEADERS_EN], enDiaryRow],
      2026,
      SYNCED_AT,
      DIARY_SHEET_TITLE_EN,
    )
    expect(parsedDiaryList[0]).toMatchObject({
      id: 'd-en-1',
      date: '2026-12-28',
      time: '08:30',
      body: 'Quiet morning walk',
      tags: ['work', 'daily'],
      mood: null,
      sheetTab: DIARY_SHEET_TITLE_EN,
    })

    const todoRecord: SyncRecord = {
      id: 't-en-1',
      type: 'todo',
      date: '2026-12-28',
      time: '09:00',
      status: '完了',
      priority: 'medium',
      dueDate: '2026-12-31',
      completedAt: '2026-12-30 14:20',
      repeat: 'weekly',
      tags: ['health'],
      body: 'Book dentist',
      updatedAt: SYNCED_AT,
      syncStatus: 'pending',
      sheetTab: TODO_SHEET_TITLE,
    }
    const enTodoRow = recordToTabRowTuple(todoRecord, 'en')
    expect(enTodoRow).toEqual([
      't-en-1',
      '2026-12-28 09:00',
      'Book dentist',
      'health',
      'Done',
      '2026-12-31',
      'Medium',
      '2026-12-30 14:20',
      'Weekly',
    ])
    const parsedTodos = parseTodoSheetRows([[...TODO_HEADERS_EN], enTodoRow], 2026, SYNCED_AT)
    expect(parsedTodos[0]).toMatchObject({
      id: 't-en-1',
      body: 'Book dentist',
      tags: ['health'],
      status: '完了',
      dueDate: '2026-12-31',
      priority: 'medium',
      completedAt: '2026-12-30 14:20',
      repeat: 'weekly',
    })
  })
})
