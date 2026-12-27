import { describe, expect, it } from 'vitest'
import type { DiaryEntry, TodoItem } from '../src/types/sheetlog'
import {
  cleanTagName,
  computeTagUsageCounts,
  getTopFrequentTags,
  replaceTagInList,
} from '../src/utils/tags'

function makeDiary(id: string, tags: string[], syncStatus: DiaryEntry['syncStatus'] = 'synced'): DiaryEntry {
  return {
    id,
    type: 'diary',
    date: '2026-12-26',
    time: '10:00',
    weekday: '土',
    mood: 3,
    tags,
    body: 'body',
    year: 2026,
    updatedAt: '2026-12-26T10:00:00.000Z',
    syncStatus,
  }
}

function makeTodo(id: string, tags: string[], syncStatus: TodoItem['syncStatus'] = 'synced'): TodoItem {
  return {
    id,
    type: 'todo',
    createdAt: '2026-12-26 10:00',
    status: '未完了',
    priority: null,
    dueDate: null,
    tags,
    content: 'task',
    updatedAt: '2026-12-26T10:00:00.000Z',
    syncStatus,
  }
}

describe('tag utilities', () => {
  it('counts tag usage across non-deleted diary and todo entries', () => {
    const counts = computeTagUsageCounts(
      [
        makeDiary('d1', ['日常', '学び']),
        makeDiary('d2', ['日常']),
        makeDiary('d3', ['日常'], 'deleted'),
      ],
      [
        makeTodo('t1', ['仕事', '学び']),
        makeTodo('t2', ['買い物'], 'deleted'),
      ],
    )
    expect(counts).toEqual({ 日常: 2, 学び: 2, 仕事: 1 })
  })

  it('ranks top 5 frequent tags and preserves Settings order on ties', () => {
    const allTags = ['仕事', '日常', '学び', '健康', '買い物', '読書', '旅行']
    const counts = { 読書: 4, 学び: 2, 旅行: 2 }
    expect(getTopFrequentTags(allTags, counts, 5)).toEqual([
      '読書',
      '学び',
      '旅行',
      '仕事',
      '日常',
    ])
  })

  it('cleans leading hashes, commas, and whitespace and deduplicates when renaming into an existing tag', () => {
    expect(cleanTagName('  仕事,メモ  ')).toBe('仕事メモ')
    expect(cleanTagName('  #読書  ')).toBe('読書')
    expect(cleanTagName('＃＃学び,ログ')).toBe('学びログ')
    expect(replaceTagInList(['仕事', '日常', '学び'], '日常', '仕事')).toEqual(['仕事', '学び'])
    expect(replaceTagInList(['仕事', '日常', '学び'], '日常', '生活')).toEqual(['仕事', '生活', '学び'])
  })
})
