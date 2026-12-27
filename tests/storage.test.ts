import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  clearAllLocalData,
  loadGuestMode,
  saveCachedDiary,
  saveGuestMode,
  saveTags,
} from '../src/services/storage'

function createMemoryStorage(): Storage {
  const store = new Map<string, string>()
  return {
    get length() {
      return store.size
    },
    clear() {
      store.clear()
    },
    getItem(key: string) {
      return store.get(key) ?? null
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null
    },
    removeItem(key: string) {
      store.delete(key)
    },
    setItem(key: string, value: string) {
      store.set(key, String(value))
    },
  }
}

describe('storage guest mode helpers', () => {
  const originalStorageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')

  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    })
  })

  afterEach(() => {
    if (originalStorageDescriptor) {
      Object.defineProperty(globalThis, 'localStorage', originalStorageDescriptor)
    } else {
      delete (globalThis as { localStorage?: Storage }).localStorage
    }
  })

  it('defaults guest mode to false and persists true/false properly', () => {
    expect(loadGuestMode()).toBe(false)

    saveGuestMode(true)
    expect(globalThis.localStorage.getItem('sheetlog_guest_mode')).toBe('true')
    expect(loadGuestMode()).toBe(true)

    saveGuestMode(false)
    expect(globalThis.localStorage.getItem('sheetlog_guest_mode')).toBeNull()
    expect(loadGuestMode()).toBe(false)
  })

  it('removes guest mode flag along with all SheetLog keys on clearAllLocalData', () => {
    saveGuestMode(true)
    saveTags(['仕事', '日常'])
    saveCachedDiary([
      {
        id: 'd1',
        type: 'diary',
        date: '2026-12-27',
        time: '09:00',
        weekday: '日',
        mood: 4,
        tags: ['日常'],
        body: 'test',
        year: 2026,
        updatedAt: '2026-12-27T09:00:00.000Z',
        syncStatus: 'pending',
      },
    ])

    clearAllLocalData()

    expect(globalThis.localStorage.getItem('sheetlog_guest_mode')).toBeNull()
    expect(globalThis.localStorage.getItem('sheetlog_tags_v1')).toBeNull()
    expect(globalThis.localStorage.getItem('sheetlog_diary_cache_v1')).toBeNull()
    expect(loadGuestMode()).toBe(false)
  })
})
