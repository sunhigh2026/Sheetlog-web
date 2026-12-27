import type { DiaryEntry, TodoItem } from '../types/sheetlog'

/**
 * Count how many non-deleted diary and ToDo records use each tag.
 */
export function computeTagUsageCounts(
  diary: DiaryEntry[],
  todos: TodoItem[],
): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const d of diary) {
    if (d.syncStatus === 'deleted') continue
    for (const tag of d.tags) {
      counts[tag] = (counts[tag] ?? 0) + 1
    }
  }
  for (const t of todos) {
    if (t.syncStatus === 'deleted') continue
    for (const tag of t.tags) {
      counts[tag] = (counts[tag] ?? 0) + 1
    }
  }
  return counts
}

/**
 * Return up to `limit` most frequently used tags.
 * Ties preserve the user's configured `allTags` order from Tag Management.
 */
export function getTopFrequentTags(
  allTags: string[],
  usageCounts: Record<string, number>,
  limit = 5,
): string[] {
  return [...allTags]
    .sort((a, b) => (usageCounts[b] ?? 0) - (usageCounts[a] ?? 0))
    .slice(0, limit)
}

/**
 * Clean a tag string: trim whitespace and strip commas (CSV delimiter in Sheets).
 */
export function cleanTagName(raw: string): string {
  return raw.trim().replace(/^[#＃]+/, '').replace(/,/g, '').trim()
}

/**
 * Replace `oldTag` with `newTag` in a tag list, deduplicating while preserving order.
 */
export function replaceTagInList(tags: string[], oldTag: string, newTag: string): string[] {
  const result: string[] = []
  const seen = new Set<string>()
  for (const t of tags) {
    const mapped = t === oldTag ? newTag : t
    if (!mapped || seen.has(mapped)) continue
    seen.add(mapped)
    result.push(mapped)
  }
  return result
}
