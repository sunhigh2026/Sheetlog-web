import type { DiaryEntry, SyncStatus, TodoItem } from '../types/sheetlog'
import { getYearFromDateString, sortDiaryEntriesDesc } from '../utils/date'

export interface PushedRecordVersion {
  updatedAt: string
  syncStatus: SyncStatus
}

function getDiarySheetYear(d: DiaryEntry): number {
  return d.sheetYear ?? d.year
}

function getTodoSheetYear(t: TodoItem, fallbackYear: number): number {
  if (t.sheetYear !== undefined) return t.sheetYear
  if (t.createdAt) return getYearFromDateString(t.createdAt, fallbackYear)
  return fallbackYear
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
    if (getDiarySheetYear(d) === year) continue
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
    (d) => getDiarySheetYear(d) === year && stillPendingIds.has(d.id),
  )
  const remoteWithoutOverridden = remoteDiary.filter((d) => !stillPendingIds.has(d.id))
  return sortDiaryEntriesDesc([
    ...otherYears,
    ...remoteWithoutOverridden,
    ...localPendingSameYear,
  ])
}

/**
 * Merge server rows for a target year (and optional previous-year incomplete ToDos)
 * with local ToDo state using version-checked rules.
 * When `isGlobalTodoSource` is true (Method B `Logpia ToDo`), `remoteTodos` is the
 * single cross-year source of truth for all synced ToDos.
 */
export function mergeYearTodos(
  current: TodoItem[],
  year: number,
  remoteTodos: TodoItem[],
  pushedVersions: Map<string, PushedRecordVersion>,
  stillPendingIds: Set<string>,
  prevYear?: number,
  remotePrevIncompleteTodos?: TodoItem[],
  isGlobalTodoSource = false,
): TodoItem[] {
  if (isGlobalTodoSource) {
    const localStillPending = current.filter((t) => stillPendingIds.has(t.id))
    const remoteWithoutOverridden = remoteTodos.filter((t) => !stillPendingIds.has(t.id))
    return [...localStillPending, ...remoteWithoutOverridden]
  }

  const otherYears: TodoItem[] = []
  const handlePrevYear = prevYear !== undefined && remotePrevIncompleteTodos !== undefined

  for (const t of current) {
    const tYear = getTodoSheetYear(t, year)
    if (tYear === year) continue

    const isPushedClean = pushedVersions.has(t.id) && !stillPendingIds.has(t.id)
    if (isPushedClean && t.syncStatus === 'deleted') {
      continue
    }

    if (handlePrevYear && tYear === prevYear) {
      // Preserve local dirty/unpushed prev-year ToDos and completed items already loaded locally;
      // refresh incomplete items authoritatively from the server's prevYearIncompleteTodos.
      if (stillPendingIds.has(t.id)) {
        otherYears.push(t)
      } else if (t.status === '完了') {
        otherYears.push(isPushedClean && t.syncStatus === 'pending' ? { ...t, syncStatus: 'synced' } : t)
      }
      continue
    }

    if (isPushedClean && t.syncStatus === 'pending') {
      otherYears.push({ ...t, syncStatus: 'synced' })
      continue
    }
    otherYears.push(t)
  }

  const prevYearMerged: TodoItem[] = handlePrevYear
    ? remotePrevIncompleteTodos.filter((t) => {
        if (stillPendingIds.has(t.id)) return false
        // Do not resurrect a prev-year item that was just completed locally
        const localCompleted = current.find(
          (c) => c.id === t.id && c.status === '完了' && !stillPendingIds.has(c.id),
        )
        return !localCompleted
      })
    : []

  const localPendingSameYear = current.filter(
    (t) => getTodoSheetYear(t, year) === year && stillPendingIds.has(t.id),
  )
  const remoteWithoutOverridden = remoteTodos.filter((t) => !stillPendingIds.has(t.id))
  return [...localPendingSameYear, ...remoteWithoutOverridden, ...prevYearMerged, ...otherYears]
}
