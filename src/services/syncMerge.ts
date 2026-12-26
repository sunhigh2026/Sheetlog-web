import type { DiaryEntry, SyncStatus, TodoItem } from '../types/sheetlog'
import { getYearFromDateString, sortDiaryEntriesDesc } from '../utils/date'

export interface PushedRecordVersion {
  updatedAt: string
  syncStatus: SyncStatus
}

/**
 * Returns IDs of records that remain dirty after a push batch completes:
 * - Never included in the pushed batch, OR
 * - Modified/deleted again during the in-flight network request (updatedAt or syncStatus changed).
 */
export function computeStillPendingIds(
  items: Array<{ id: string; updatedAt: string; syncStatus: SyncStatus }>,
  pushedVersions: Map<string, PushedRecordVersion>,
): Set<string> {
  const stillPending = new Set<string>()
  for (const item of items) {
    if (item.syncStatus !== 'pending' && item.syncStatus !== 'deleted') continue
    const pushed = pushedVersions.get(item.id)
    if (!pushed || pushed.updatedAt !== item.updatedAt || pushed.syncStatus !== item.syncStatus) {
      stillPending.add(item.id)
    }
  }
  return stillPending
}

/**
 * Merge server rows for a target year with local diary state:
 * - For OTHER years: preserves records, while promoting pushed pending -> synced and pruning pushed deleted.
 * - For TARGET year: keeps local records that are still pending/deleted (edited mid-flight or unpushed),
 *   and replaces synced records with authoritative server rows.
 */
export function mergeYearDiary(
  current: DiaryEntry[],
  year: number,
  remoteDiary: DiaryEntry[],
  pushedVersions: Map<string, PushedRecordVersion>,
  stillPendingIds: Set<string>,
): DiaryEntry[] {
  const otherYears: DiaryEntry[] = []
  for (const d of current) {
    if (d.year === year) continue
    if (pushedVersions.has(d.id) && !stillPendingIds.has(d.id)) {
      if (d.syncStatus === 'deleted') continue
      if (d.syncStatus === 'pending') {
        otherYears.push({ ...d, syncStatus: 'synced' })
        continue
      }
    }
    otherYears.push(d)
  }

  const localPendingSameYear = current.filter(
    (d) => d.year === year && stillPendingIds.has(d.id),
  )
  const remoteWithoutOverridden = remoteDiary.filter((d) => !stillPendingIds.has(d.id))
  return sortDiaryEntriesDesc([
    ...otherYears,
    ...remoteWithoutOverridden,
    ...localPendingSameYear,
  ])
}

/**
 * Merge server rows for a target year with local ToDo state using the same version-checked rules.
 */
export function mergeYearTodos(
  current: TodoItem[],
  year: number,
  remoteTodos: TodoItem[],
  pushedVersions: Map<string, PushedRecordVersion>,
  stillPendingIds: Set<string>,
): TodoItem[] {
  const otherYears: TodoItem[] = []
  for (const t of current) {
    if (getYearFromDateString(t.createdAt) === year) continue
    if (pushedVersions.has(t.id) && !stillPendingIds.has(t.id)) {
      if (t.syncStatus === 'deleted') continue
      if (t.syncStatus === 'pending') {
        otherYears.push({ ...t, syncStatus: 'synced' })
        continue
      }
    }
    otherYears.push(t)
  }

  const localPendingSameYear = current.filter(
    (t) => getYearFromDateString(t.createdAt) === year && stillPendingIds.has(t.id),
  )
  const remoteWithoutOverridden = remoteTodos.filter((t) => !stillPendingIds.has(t.id))
  return [...localPendingSameYear, ...remoteWithoutOverridden, ...otherYears]
}
