import { describe, expect, it } from 'vitest'
import type { TodoItem } from '../src/types/sheetlog'
import {
  formatCompletedAtShort,
  formatTodoDueDate,
  getNextRepeatDate,
  getPreviousMonthSameDate,
  getPreviousYearSameDate,
  parseDateParts,
  selectTodayTodos,
  sortTodoItems,
} from '../src/utils/date'

function todo(partial: Partial<TodoItem> & { id: string }): TodoItem {
  return {
    type: 'todo',
    createdAt: '2026-12-20 09:00',
    status: '未完了',
    priority: null,
    dueDate: null,
    tags: [],
    content: partial.id,
    updatedAt: '2026-12-20T09:00:00.000Z',
    syncStatus: 'synced',
    ...partial,
  }
}

describe('date and todo helpers', () => {
  const today = '2026-12-26'

  it('sorts todos by due bucket, priority, and createdAt', () => {
    const items = [
      todo({ id: 'none-low', priority: 'low' }),
      todo({ id: 'future', dueDate: '2026-12-29' }),
      todo({ id: 'today-med', dueDate: '2026-12-26', priority: 'medium' }),
      todo({ id: 'today-high', dueDate: '2026-12-26', priority: 'high' }),
      todo({ id: 'overdue', dueDate: '2026-12-24' }),
    ]

    expect(sortTodoItems(items, 'due', today).map((t) => t.id)).toEqual([
      'overdue',
      'today-high',
      'today-med',
      'future',
      'none-low',
    ])

    expect(sortTodoItems(items, 'priority', today).map((t) => t.id)).toEqual([
      'today-high',
      'today-med',
      'none-low',
      'overdue',
      'future',
    ])
  })

  it('selects at most 5 eligible today todos excluding completed and deleted', () => {
    const items = [
      todo({ id: 'done', dueDate: today, status: '完了' }),
      todo({ id: 'deleted', dueDate: today, syncStatus: 'deleted' }),
      todo({ id: 'future-low', dueDate: '2026-12-30', priority: 'low' }),
      todo({ id: 'high-1', priority: 'high' }),
      todo({ id: 'today-1', dueDate: today }),
      todo({ id: 'created-today', createdAt: `${today} 08:00` }),
      todo({ id: 'overdue-1', dueDate: '2026-12-25' }),
      todo({ id: 'overdue-2', dueDate: '2026-12-24' }),
      todo({ id: 'overdue-3', dueDate: '2026-12-23' }),
    ]
    const selected = selectTodayTodos(items, today)
    expect(selected).toHaveLength(5)
    expect(selected.map((t) => t.id)).toEqual([
      'overdue-3',
      'overdue-2',
      'overdue-1',
      'today-1',
      'high-1',
    ])
  })

  it('flags overdue and today due dates as urgent', () => {
    expect(formatTodoDueDate('2026-12-25', today)).toMatchObject({
      isUrgent: true,
      isOverdue: true,
      isToday: false,
    })
    expect(formatTodoDueDate('2026-12-26', today)).toMatchObject({
      isUrgent: true,
      isOverdue: false,
      isToday: true,
    })
    expect(formatTodoDueDate('2026-12-28', today)).toMatchObject({
      isUrgent: false,
      isOverdue: false,
      isToday: false,
    })
    expect(formatTodoDueDate(null, today)).toBeNull()
  })

  it('parses valid YYYY-MM-DD parts and falls back to today for invalid inputs', () => {
    expect(parseDateParts('2026-12-27')).toEqual({ year: 2026, month: 12, day: 27 })
    expect(parseDateParts('2024-02-29')).toEqual({ year: 2024, month: 2, day: 29 })

    const now = new Date()
    const expectedToday = {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
    }
    expect(parseDateParts('invalid')).toEqual(expectedToday)
    expect(parseDateParts('1969-12-31')).toEqual(expectedToday)
    expect(parseDateParts('2026-13-01')).toEqual(expectedToday)
    expect(parseDateParts('2026-00-10')).toEqual(expectedToday)
    expect(parseDateParts('2026-05-32')).toEqual(expectedToday)
  })

  it('computes next repeat dates across month-end clamping and year boundaries', () => {
    expect(getNextRepeatDate('2026-12-31', 'daily')).toBe('2027-01-01')
    expect(getNextRepeatDate('2026-12-28', 'weekly')).toBe('2027-01-04')
    expect(getNextRepeatDate('2026-12-31', 'monthly')).toBe('2027-01-31')
    expect(getNextRepeatDate('2026-01-31', 'monthly')).toBe('2026-02-28')
    expect(getNextRepeatDate('2028-01-31', 'monthly')).toBe('2028-02-29')
  })

  it('formats completion timestamps compactly', () => {
    expect(formatCompletedAtShort('2026-12-31 09:05', '2026-12-31')).toBe('12/31 09:05')
    expect(formatCompletedAtShort('2025-12-31 23:45', '2026-12-31')).toBe('2025/12/31 23:45')
    expect(formatCompletedAtShort(null, '2026-12-31')).toBeNull()
  })

  it('computes On This Day dates safely across January, 31st, and leap days', () => {
    expect(getPreviousMonthSameDate('2026-01-15')).toBe('2025-12-15')
    expect(getPreviousMonthSameDate('2026-12-30')).toBe('2026-11-30')
    expect(getPreviousMonthSameDate('2026-12-31')).toBeNull()
    expect(getPreviousMonthSameDate('2026-03-31')).toBeNull()
    expect(getPreviousMonthSameDate('2026-03-29')).toBeNull()
    expect(getPreviousMonthSameDate('2024-03-29')).toBe('2024-02-29')
    expect(getPreviousMonthSameDate('2026-05-31')).toBeNull()

    expect(getPreviousYearSameDate('2026-12-31')).toBe('2025-12-31')
    expect(getPreviousYearSameDate('2024-02-29')).toBeNull()
    expect(getPreviousYearSameDate('2025-02-28')).toBe('2024-02-28')
    expect(getPreviousYearSameDate('1970-01-01')).toBeNull()
  })
})
