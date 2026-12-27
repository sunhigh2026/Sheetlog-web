import { describe, expect, it } from 'vitest'
import {
  computeStillPendingIds,
  mergeYearDiary,
  mergeYearTodos,
  type PushedRecordVersion,
} from '../src/services/syncMerge'
import type { DiaryEntry, TodoItem } from '../src/types/sheetlog'

function makeDiary(overrides: Partial<DiaryEntry>): DiaryEntry {
  return {
    id: 'd1',
    type: 'diary',
    date: '2026-12-26',
    time: '10:00',
    weekday: '土',
    mood: 3,
    tags: [],
    body: 'initial',
    year: 2026,
    updatedAt: '2026-12-26T10:00:00.000Z',
    syncStatus: 'synced',
    ...overrides,
  }
}

function makeTodo(overrides: Partial<TodoItem>): TodoItem {
  return {
    id: 't1',
    type: 'todo',
    createdAt: '2026-12-26 10:00',
    status: '未完了',
    priority: null,
    dueDate: null,
    tags: [],
    content: 'task',
    updatedAt: '2026-12-26T10:00:00.000Z',
    syncStatus: 'synced',
    ...overrides,
  }
}

describe('syncMerge', () => {
  it('preserves mid-flight edits when server returns older snapshot', () => {
    const pushed = new Map<string, PushedRecordVersion>([
      ['d1', { updatedAt: '2026-12-26T10:00:00.000Z', syncStatus: 'pending' }],
    ])
    const current = [
      makeDiary({
        id: 'd1',
        body: 'edited mid-flight',
        updatedAt: '2026-12-26T10:00:05.000Z',
        syncStatus: 'pending',
      }),
    ]
    const remote = [
      makeDiary({
        id: 'd1',
        body: 'stale server copy',
        updatedAt: '2026-12-26T10:00:01.000Z',
        syncStatus: 'synced',
      }),
      makeDiary({
        id: 'd2',
        body: 'from other device',
        updatedAt: '2026-12-26T10:00:01.000Z',
        syncStatus: 'synced',
      }),
    ]

    const stillPending = computeStillPendingIds(current, pushed)
    expect(stillPending.has('d1')).toBe(true)

    const merged = mergeYearDiary(current, 2026, remote, pushed, stillPending)
    expect(merged.find((d) => d.id === 'd1')?.body).toBe('edited mid-flight')
    expect(merged.find((d) => d.id === 'd2')?.body).toBe('from other device')
  })

  it('promotes pushed other-year pending records to synced and prunes deleted ones', () => {
    const pushed = new Map<string, PushedRecordVersion>([
      ['d-old-edit', { updatedAt: '2025-12-31T10:00:00.000Z', syncStatus: 'pending' }],
      ['d-old-del', { updatedAt: '2025-12-30T10:00:00.000Z', syncStatus: 'deleted' }],
    ])
    const current = [
      makeDiary({
        id: 'd-old-edit',
        date: '2025-12-31',
        year: 2025,
        updatedAt: '2025-12-31T10:00:00.000Z',
        syncStatus: 'pending',
      }),
      makeDiary({
        id: 'd-old-del',
        date: '2025-12-30',
        year: 2025,
        updatedAt: '2025-12-30T10:00:00.000Z',
        syncStatus: 'deleted',
      }),
    ]

    const stillPending = computeStillPendingIds(current, pushed)
    const merged = mergeYearDiary(current, 2026, [], pushed, stillPending)
    expect(merged).toHaveLength(1)
    expect(merged[0]).toMatchObject({ id: 'd-old-edit', syncStatus: 'synced' })
  })

  it('applies identical version-checked rules for todos', () => {
    const pushed = new Map<string, PushedRecordVersion>([
      ['t-old', { updatedAt: '2025-11-01T10:00:00.000Z', syncStatus: 'pending' }],
    ])
    const current = [
      makeTodo({
        id: 't-old',
        createdAt: '2025-11-01 09:00',
        updatedAt: '2025-11-01T10:00:00.000Z',
        syncStatus: 'pending',
      }),
      makeTodo({
        id: 't-cur',
        createdAt: '2026-12-26 10:00',
        content: 'updated mid-flight',
        updatedAt: '2026-12-26T10:00:10.000Z',
        syncStatus: 'pending',
      }),
    ]
    const stillPending = computeStillPendingIds(current, pushed)
    const merged = mergeYearTodos(
      current,
      2026,
      [makeTodo({ id: 't-cur', content: 'old server', syncStatus: 'synced' })],
      pushed,
      stillPending,
    )
    expect(merged.find((t) => t.id === 't-old')?.syncStatus).toBe('synced')
    expect(merged.find((t) => t.id === 't-cur')?.content).toBe('updated mid-flight')
  })

  it('merges previous-year incomplete ToDos without resurrecting locally completed items', () => {
    const pushed = new Map<string, PushedRecordVersion>()
    const current = [
      makeTodo({
        id: 'prev-completed-locally',
        createdAt: '2026-12-30 09:00',
        sheetYear: 2026,
        status: '完了',
        syncStatus: 'synced',
      }),
      makeTodo({
        id: 'prev-removed-remotely',
        createdAt: '2026-12-28 09:00',
        sheetYear: 2026,
        status: '未完了',
        syncStatus: 'synced',
      }),
    ]
    const remotePrevIncomplete = [
      makeTodo({
        id: 'prev-open-remote',
        createdAt: '2026-12-31 10:00',
        sheetYear: 2026,
        status: '未完了',
        syncStatus: 'synced',
      }),
      makeTodo({
        id: 'prev-completed-locally',
        createdAt: '2026-12-30 09:00',
        sheetYear: 2026,
        status: '未完了',
        syncStatus: 'synced',
      }),
    ]

    const merged = mergeYearTodos(
      current,
      2027,
      [],
      pushed,
      new Set(),
      2026,
      remotePrevIncomplete,
    )
    expect(merged.map((t) => t.id).sort()).toEqual([
      'prev-completed-locally',
      'prev-open-remote',
    ])
    expect(merged.find((t) => t.id === 'prev-completed-locally')?.status).toBe('完了')
  })

  it('scopes dateUnknown diary records by sheetYear during merge', () => {
    const current = [
      makeDiary({
        id: 'u-2025',
        date: '',
        time: '',
        dateUnknown: true,
        year: 2025,
        sheetYear: 2025,
        syncStatus: 'synced',
      }),
      makeDiary({
        id: 'u-2026-stale',
        date: '',
        time: '',
        dateUnknown: true,
        year: 2026,
        sheetYear: 2026,
        syncStatus: 'synced',
      }),
    ]
    const merged = mergeYearDiary(current, 2026, [], new Map(), new Set())
    expect(merged.map((d) => d.id)).toEqual(['u-2025'])
  })
})
