import { describe, expect, it } from 'vitest'
import { normalizeDueDate, validateSyncRecord } from '../shared/sync'
import { isLegacySixColumnHeader, parseSheetRows, recordToRowTuple } from '../worker/sheets'

const SYNCED_AT = '2026-12-26T12:00:00.000Z'

describe('sheets parsing and validation', () => {
  it('parses unified A-H rows including diary and todo records', () => {
    const rows = [
      ['ID', '日時', '種別', '本文', 'タグ', '気分・状態', '期限', '優先度'],
      ['id-1', '2026-12-26 09:30', '日記', '静かな朝', '日常, 朝', '5', '', ''],
      ['id-2', '2026-12-26 10:00', 'ToDo', '資料作成', '仕事', '未完了', '2026/12/28', '高'],
      ['id-3', '2026-12-26 11:00', 'ToDo', '旧Must', '', '完了', '不正な日付', 'Must'],
    ]
    const records = parseSheetRows(rows, 2026, SYNCED_AT)
    expect(records).toHaveLength(3)
    expect(records[0]).toMatchObject({
      id: 'id-1',
      type: 'diary',
      mood: 5,
      tags: ['日常', '朝'],
      body: '静かな朝',
    })
    expect(records[1]).toMatchObject({
      id: 'id-2',
      type: 'todo',
      status: '未完了',
      dueDate: '2026-12-28',
      priority: 'high',
    })
    expect(records[2]).toMatchObject({
      id: 'id-3',
      type: 'todo',
      status: '完了',
      dueDate: null,
      priority: 'high',
    })
  })

  it('parses 6-column unified sheets without error', () => {
    const rows = [
      ['ID', '日時', '種別', '本文', 'タグ', '気分・状態'],
      ['id-1', '2026-12-20 08:00', 'ToDo', '買い物', '日常', '未完了'],
    ]
    const records = parseSheetRows(rows, 2026, SYNCED_AT)
    expect(records).toHaveLength(1)
    expect(records[0]).toMatchObject({ dueDate: null, priority: null, status: '未完了' })
  })

  it('detects and parses legacy 6-column Android sheets', () => {
    const header = ['日付', '時刻', '曜日', '気分', 'タグ', '本文']
    expect(isLegacySixColumnHeader(header)).toBe(true)
    const records = parseSheetRows(
      [header, ['2026-12-01', '21:15', '火', '4', '学び', '読書メモ']],
      2026,
      SYNCED_AT,
    )
    expect(records).toEqual([
      {
        id: 'legacy_2026_row_2',
        type: 'diary',
        date: '2026-12-01',
        time: '21:15',
        body: '読書メモ',
        tags: ['学び'],
        mood: 4,
        dueDate: null,
        priority: null,
        updatedAt: SYNCED_AT,
        syncStatus: 'synced',
      },
    ])
  })

  it('preserves formula-like strings verbatim for RAW writes', () => {
    for (const payload of ['=SUM(A1:A2)', '+cmd', '-1+2', '@mention']) {
      const tuple = recordToRowTuple({
        id: 'id-f',
        type: 'diary',
        date: '2026-12-26',
        time: '12:00',
        body: payload,
        tags: [],
        mood: 3,
        updatedAt: SYNCED_AT,
        syncStatus: 'pending',
      })
      expect(tuple[3]).toBe(payload)
    }
  })

  it('normalizes invalid due dates to null', () => {
    expect(normalizeDueDate('2026-12-31')).toBe('2026-12-31')
    expect(normalizeDueDate('2026/1/5')).toBe('2026-01-05')
    expect(normalizeDueDate('2026年12月26日')).toBe('2026-12-26')
    expect(normalizeDueDate('なし')).toBeNull()
    expect(normalizeDueDate('2026-02-30')).toBeNull()
    expect(normalizeDueDate('not-a-date')).toBeNull()
  })

  it('validates SyncRecord strictly including 10,000-char body cap', () => {
    const valid = validateSyncRecord({
      id: 'abc-123',
      type: 'todo',
      date: '2026-12-26',
      time: '14:00',
      body: 'テスト',
      tags: ['仕事'],
      status: '未完了',
      dueDate: '2026-12-31',
      priority: 'medium',
      updatedAt: SYNCED_AT,
      syncStatus: 'pending',
    })
    expect(valid?.priority).toBe('medium')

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

    expect(
      validateSyncRecord({
        id: 'bad-tags',
        type: 'diary',
        date: '2026-12-26',
        time: '14:00',
        body: 'ok',
        tags: 'not-an-array',
        updatedAt: SYNCED_AT,
        syncStatus: 'pending',
      }),
    ).toBeNull()
  })
})
