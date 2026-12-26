import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  clearSyncMetadataOnDisconnect,
  loadCachedDiary,
  loadCachedTodos,
  loadFirstRecordTipDismissed,
  loadFolderUrl,
  loadLastSyncedAt,
  loadSavedTags,
  loadSpreadsheetUrl,
  loadWasConnected,
  saveCachedDiary,
  saveCachedTodos,
  saveFirstRecordTipDismissed,
  saveFolderUrl,
  saveLastSyncedAt,
  saveSpreadsheetUrl,
  saveTags,
  saveWasConnected,
} from '../services/storage'
import {
  classifySyncError,
  diaryToSyncRecord,
  fetchAuthMe,
  logoutGoogleSession,
  pullYearFromServer,
  pushBatchToServer,
  splitSyncRecords,
  startGoogleLogin,
  todoToSyncRecord,
} from '../services/syncApi'
import type {
  AuthUser,
  DiaryEntry,
  HeaderSyncStatus,
  MoodLevel,
  SyncError,
  SyncRecord,
  TodoItem,
  TodoPriority,
  TodoStatus,
} from '../types/sheetlog'
import {
  generateUuid,
  getJapaneseWeekday,
  getNowDateTime,
  getYearFromDateString,
  sortDiaryEntriesDesc,
  splitCreatedAt,
} from '../utils/date'

export interface AddDiaryInput {
  date: string
  time: string
  mood: MoodLevel
  tags: string[]
  body: string
}

export interface AddTodoInput {
  createdAt: string
  priority?: TodoPriority | null
  dueDate?: string | null
  tags: string[]
  content: string
}

const FOCUS_SYNC_COOLDOWN_MS = 30_000
const PUSH_DEBOUNCE_MS = 650

function readInitialAuthParam(): string | null {
  if (typeof window === 'undefined') return null
  return new URL(window.location.href).searchParams.get('auth')
}

function getInitialAuthNotice(param: string | null): string | null {
  if (param === 'cancelled') {
    return 'Googleログインがキャンセルされました。ローカルモードのまま利用できます。'
  }
  return null
}

function getInitialSyncError(param: string | null): SyncError | null {
  if (param === 'misconfigured') {
    return {
      kind: 'auth_unavailable',
      message: 'OAuth環境変数が未設定のため連携できません。',
    }
  }
  if (param && param !== 'connected' && param !== 'cancelled') {
    return {
      kind: 'auth_expired',
      message: 'Google認証を完了できませんでした。もう一度お試しください。',
    }
  }
  return null
}

/**
 * Merge server rows for a target year with local state:
 * - Preserves records belonging to OTHER years.
 * - Preserves local `pending` / `deleted` records not yet flushed to server.
 * - Replaces `synced` records for the target year with authoritative server rows.
 */
function mergeYearDiary(
  current: DiaryEntry[],
  year: number,
  remoteDiary: DiaryEntry[],
  pendingIds: Set<string>,
): DiaryEntry[] {
  const otherYears = current.filter((d) => d.year !== year)
  const localPendingSameYear = current.filter(
    (d) => d.year === year && pendingIds.has(d.id),
  )
  const remoteWithoutOverridden = remoteDiary.filter((d) => !pendingIds.has(d.id))
  return sortDiaryEntriesDesc([
    ...otherYears,
    ...remoteWithoutOverridden,
    ...localPendingSameYear,
  ])
}

function mergeYearTodos(
  current: TodoItem[],
  year: number,
  remoteTodos: TodoItem[],
  pendingIds: Set<string>,
): TodoItem[] {
  const otherYears = current.filter((t) => getYearFromDateString(t.createdAt) !== year)
  const localPendingSameYear = current.filter(
    (t) => getYearFromDateString(t.createdAt) === year && pendingIds.has(t.id),
  )
  const remoteWithoutOverridden = remoteTodos.filter((t) => !pendingIds.has(t.id))
  return [...localPendingSameYear, ...remoteWithoutOverridden, ...otherYears]
}

export function useSheetLog() {
  const [currentYear] = useState(() => new Date().getFullYear())
  const [diary, setDiary] = useState<DiaryEntry[]>(() => sortDiaryEntriesDesc(loadCachedDiary()))
  const [todos, setTodos] = useState<TodoItem[]>(() => loadCachedTodos())
  const [customTags, setCustomTags] = useState<string[]>(() => loadSavedTags())
  const [spreadsheetUrl, setSpreadsheetUrl] = useState<string | null>(() => loadSpreadsheetUrl())
  const [folderUrl, setFolderUrl] = useState<string | null>(() => loadFolderUrl())
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => loadLastSyncedAt())

  const [user, setUser] = useState<AuthUser | null>(null)
  const [authChecked, setAuthChecked] = useState(false)
  const [isSyncing, setIsSyncing] = useState(false)
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  const [syncError, setSyncError] = useState<SyncError | null>(() =>
    getInitialSyncError(readInitialAuthParam()),
  )
  const [authNotice, setAuthNotice] = useState<string | null>(() =>
    getInitialAuthNotice(readInitialAuthParam()),
  )
  const [firstRecordTipDismissed, setFirstRecordTipDismissed] = useState<boolean>(() =>
    loadFirstRecordTipDismissed(),
  )
  const [justCreatedFirstLocal, setJustCreatedFirstLocal] = useState(false)

  const diaryRef = useRef(diary)
  const todosRef = useRef(todos)
  const userRef = useRef(user)
  const syncingRef = useRef(false)
  const lastAutoSyncAtRef = useRef(0)
  const pushTimerRef = useRef<number | null>(null)
  const loadedYearsRef = useRef<Set<number>>(new Set())

  useEffect(() => {
    diaryRef.current = diary
    saveCachedDiary(diary)
  }, [diary])

  useEffect(() => {
    todosRef.current = todos
    saveCachedTodos(todos)
  }, [todos])

  useEffect(() => {
    userRef.current = user
  }, [user])

  const allTags = useMemo(() => {
    const set = new Set<string>(customTags)
    for (const d of diary) {
      if (d.syncStatus !== 'deleted') d.tags.forEach((t) => set.add(t))
    }
    for (const t of todos) {
      if (t.syncStatus !== 'deleted') t.tags.forEach((tag) => set.add(tag))
    }
    return Array.from(set)
  }, [customTags, diary, todos])

  const addCustomTag = useCallback((tag: string) => {
    const cleaned = tag.trim().replace(/,/g, '')
    if (!cleaned) return
    setCustomTags((prev) => {
      if (prev.includes(cleaned)) return prev
      const next = [...prev, cleaned]
      saveTags(next)
      return next
    })
  }, [])

  const applyServerPayload = useCallback(
    (payload: Awaited<ReturnType<typeof pullYearFromServer>>, pushedPendingIds: Set<string>) => {
      const { diary: remoteDiary, todos: remoteTodos } = splitSyncRecords(payload.records)
      // Items pushed successfully are no longer pending; only items edited DURING the request remain pending
      const stillPendingIds = new Set<string>()
      for (const d of diaryRef.current) {
        if ((d.syncStatus === 'pending' || d.syncStatus === 'deleted') && !pushedPendingIds.has(d.id)) {
          stillPendingIds.add(d.id)
        }
      }
      for (const t of todosRef.current) {
        if ((t.syncStatus === 'pending' || t.syncStatus === 'deleted') && !pushedPendingIds.has(t.id)) {
          stillPendingIds.add(t.id)
        }
      }

      setDiary((prev) => mergeYearDiary(prev, payload.year, remoteDiary, stillPendingIds))
      setTodos((prev) => mergeYearTodos(prev, payload.year, remoteTodos, stillPendingIds))
      setSpreadsheetUrl(payload.spreadsheetUrl)
      saveSpreadsheetUrl(payload.spreadsheetUrl)
      setFolderUrl(payload.folderUrl)
      saveFolderUrl(payload.folderUrl)
      setLastSyncedAt(payload.syncedAt)
      saveLastSyncedAt(payload.syncedAt)
      loadedYearsRef.current.add(payload.year)
      lastAutoSyncAtRef.current = Date.now()
    },
    [],
  )

  const syncWithServer = useCallback(
    async (options?: { year?: number; respectCooldown?: boolean }) => {
      if (syncingRef.current) return
      if (!userRef.current) return
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsOnline(false)
        return
      }

      if (
        options?.respectCooldown &&
        Date.now() - lastAutoSyncAtRef.current < FOCUS_SYNC_COOLDOWN_MS
      ) {
        return
      }

      const targetYear = options?.year ?? currentYear
      syncingRef.current = true
      setIsSyncing(true)
      setSyncError(null)

      try {
        const changes: SyncRecord[] = [
          ...diaryRef.current
            .filter((d) => d.syncStatus === 'pending' || d.syncStatus === 'deleted')
            .map(diaryToSyncRecord),
          ...todosRef.current
            .filter((t) => t.syncStatus === 'pending' || t.syncStatus === 'deleted')
            .map(todoToSyncRecord),
        ]

        const pushedIds = new Set(changes.map((c) => c.id))

        const payload =
          changes.length > 0
            ? await pushBatchToServer(targetYear, changes)
            : await pullYearFromServer(targetYear)

        applyServerPayload(payload, pushedIds)
      } catch (err) {
        const classified = classifySyncError(err)
        setSyncError(classified)
        if (classified.kind === 'auth_expired') {
          setUser(null)
          userRef.current = null
        }
      } finally {
        syncingRef.current = false
        setIsSyncing(false)
      }
    },
    [applyServerPayload, currentYear],
  )

  const scheduleDebouncedPush = useCallback(() => {
    if (!userRef.current) return
    if (pushTimerRef.current !== null) {
      window.clearTimeout(pushTimerRef.current)
    }
    pushTimerRef.current = window.setTimeout(() => {
      pushTimerRef.current = null
      void syncWithServer()
    }, PUSH_DEBOUNCE_MS)
  }, [syncWithServer])

  const loadYearIfConnected = useCallback(
    async (year: number) => {
      if (!userRef.current) return
      if (loadedYearsRef.current.has(year)) return
      if (syncingRef.current) return
      await syncWithServer({ year })
    },
    [syncWithServer],
  )

  // Initial auth check + URL callback cleanup + auto-merge local data on login
  useEffect(() => {
    let active = true
    const authParam = readInitialAuthParam()
    if (authParam) {
      const url = new URL(window.location.href)
      url.searchParams.delete('auth')
      window.history.replaceState({}, '', url.pathname + url.search + url.hash)
    }

    const bootstrap = async () => {
      const me = await fetchAuthMe()
      if (!active) return

      if (me.authenticated && me.user) {
        setUser(me.user)
        userRef.current = me.user
        saveWasConnected(true)
        setAuthChecked(true)
        // Automatically uploads (merges) any pending local trial records and pulls latest
        await syncWithServer({ year: currentYear })
      } else {
        setAuthChecked(true)
        if (me.expired || (loadWasConnected() && !authParam)) {
          setSyncError({
            kind: 'auth_expired',
            message: 'Googleアカウントの認証が切れました。設定から再連携してください。',
          })
        }
      }
    }

    void bootstrap()
    return () => {
      active = false
      if (pushTimerRef.current !== null) {
        window.clearTimeout(pushTimerRef.current)
      }
    }
  }, [currentYear, syncWithServer])

  // Auto-sync on online, focus, and visibilitychange (30s cooldown)
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true)
      if (userRef.current) {
        void syncWithServer()
      }
    }
    const handleOffline = () => {
      setIsOnline(false)
    }
    const handleFocus = () => {
      if (userRef.current) {
        void syncWithServer({ respectCooldown: true })
      }
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && userRef.current) {
        void syncWithServer({ respectCooldown: true })
      }
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    window.addEventListener('focus', handleFocus)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('focus', handleFocus)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [syncWithServer])

  const maybeShowFirstLocalTip = useCallback(() => {
    if (userRef.current || firstRecordTipDismissed) return
    const existingCount =
      diaryRef.current.filter((d) => d.syncStatus !== 'deleted').length +
      todosRef.current.filter((t) => t.syncStatus !== 'deleted').length
    if (existingCount === 0) {
      setJustCreatedFirstLocal(true)
    }
  }, [firstRecordTipDismissed])

  const dismissFirstRecordTip = useCallback(() => {
    setJustCreatedFirstLocal(false)
    setFirstRecordTipDismissed(true)
    saveFirstRecordTipDismissed(true)
  }, [])

  // --- Optimistic CRUD ---

  const addDiaryEntry = useCallback(
    async (input: AddDiaryInput) => {
      const cleanedBody = input.body.trim()
      if (!cleanedBody) return
      maybeShowFirstLocalTip()

      const entry: DiaryEntry = {
        id: generateUuid(),
        type: 'diary',
        date: input.date,
        time: input.time,
        weekday: getJapaneseWeekday(input.date),
        mood: input.mood,
        tags: input.tags,
        body: cleanedBody,
        year: getYearFromDateString(input.date),
        updatedAt: new Date().toISOString(),
        syncStatus: 'pending',
      }

      setDiary((prev) => sortDiaryEntriesDesc([entry, ...prev]))
      scheduleDebouncedPush()
    },
    [maybeShowFirstLocalTip, scheduleDebouncedPush],
  )

  const updateDiaryEntry = useCallback(
    async (
      id: string,
      patch: { date: string; time: string; mood: MoodLevel; tags: string[]; body: string },
    ) => {
      const nowIso = new Date().toISOString()
      setDiary((prev) =>
        sortDiaryEntriesDesc(
          prev.map((d) =>
            d.id === id
              ? {
                  ...d,
                  date: patch.date,
                  time: patch.time,
                  weekday: getJapaneseWeekday(patch.date),
                  mood: patch.mood,
                  tags: patch.tags,
                  body: patch.body.trim(),
                  year: getYearFromDateString(patch.date),
                  updatedAt: nowIso,
                  syncStatus: 'pending',
                }
              : d,
          ),
        ),
      )
      scheduleDebouncedPush()
    },
    [scheduleDebouncedPush],
  )

  const deleteDiaryEntry = useCallback(
    async (id: string) => {
      if (!userRef.current) {
        setDiary((prev) => prev.filter((d) => d.id !== id))
        return
      }
      const nowIso = new Date().toISOString()
      setDiary((prev) =>
        prev.map((d) =>
          d.id === id ? { ...d, updatedAt: nowIso, syncStatus: 'deleted' } : d,
        ),
      )
      scheduleDebouncedPush()
    },
    [scheduleDebouncedPush],
  )

  const addTodoItem = useCallback(
    async (input: AddTodoInput) => {
      const cleanedContent = input.content.trim()
      if (!cleanedContent) return
      maybeShowFirstLocalTip()

      const todo: TodoItem = {
        id: generateUuid(),
        type: 'todo',
        createdAt: input.createdAt,
        status: '未完了',
        priority: input.priority ?? null,
        dueDate: input.dueDate ?? null,
        tags: input.tags,
        content: cleanedContent,
        updatedAt: new Date().toISOString(),
        syncStatus: 'pending',
      }

      setTodos((prev) => [todo, ...prev])
      scheduleDebouncedPush()
    },
    [maybeShowFirstLocalTip, scheduleDebouncedPush],
  )

  const updateTodoItem = useCallback(
    async (
      id: string,
      patch: Partial<{
        status: TodoStatus
        priority: TodoPriority | null
        dueDate: string | null
        tags: string[]
        content: string
      }>,
    ) => {
      const nowIso = new Date().toISOString()
      setTodos((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                status: patch.status ?? t.status,
                priority: patch.priority !== undefined ? patch.priority : t.priority,
                dueDate: patch.dueDate !== undefined ? patch.dueDate : t.dueDate,
                tags: patch.tags ?? t.tags,
                content: patch.content !== undefined ? patch.content.trim() : t.content,
                updatedAt: nowIso,
                syncStatus: 'pending',
              }
            : t,
        ),
      )
      scheduleDebouncedPush()
    },
    [scheduleDebouncedPush],
  )

  const toggleTodoStatus = useCallback(
    async (id: string): Promise<TodoStatus | null> => {
      const target = todosRef.current.find((t) => t.id === id)
      if (!target) return null
      const nextStatus: TodoStatus = target.status === '完了' ? '未完了' : '完了'
      await updateTodoItem(id, { status: nextStatus })
      return nextStatus
    },
    [updateTodoItem],
  )

  const deleteTodoItem = useCallback(
    async (id: string) => {
      if (!userRef.current) {
        setTodos((prev) => prev.filter((t) => t.id !== id))
        return
      }
      const nowIso = new Date().toISOString()
      setTodos((prev) =>
        prev.map((t) =>
          t.id === id ? { ...t, updatedAt: nowIso, syncStatus: 'deleted' } : t,
        ),
      )
      scheduleDebouncedPush()
    },
    [scheduleDebouncedPush],
  )

  const convertDiaryToTodo = useCallback(
    async (entry: DiaryEntry) => {
      const createdAt = `${entry.date} ${entry.time}`
      await addTodoItem({
        createdAt,
        priority: null,
        dueDate: null,
        tags: entry.tags,
        content: entry.body,
      })
      await deleteDiaryEntry(entry.id)
    },
    [addTodoItem, deleteDiaryEntry],
  )

  const convertTodoToDiary = useCallback(
    async (item: TodoItem) => {
      const { date, time } = splitCreatedAt(item.createdAt)
      await addDiaryEntry({
        date,
        time,
        mood: 3,
        tags: item.tags,
        body: item.content,
      })
      await deleteTodoItem(item.id)
    },
    [addDiaryEntry, deleteTodoItem],
  )

  const connectGoogle = useCallback(() => {
    startGoogleLogin()
  }, [])

  const disconnectGoogle = useCallback(async () => {
    if (pushTimerRef.current !== null) {
      window.clearTimeout(pushTimerRef.current)
      pushTimerRef.current = null
    }
    await logoutGoogleSession()
    clearSyncMetadataOnDisconnect()
    setUser(null)
    userRef.current = null
    setSpreadsheetUrl(null)
    setFolderUrl(null)
    setLastSyncedAt(null)
    setSyncError(null)
    loadedYearsRef.current.clear()
    // Keep existing records locally marked pending so nothing is lost on disconnect
    setDiary((prev) => prev.filter((d) => d.syncStatus !== 'deleted').map((d) => ({ ...d, syncStatus: 'pending' })))
    setTodos((prev) => prev.filter((t) => t.syncStatus !== 'deleted').map((t) => ({ ...t, syncStatus: 'pending' })))
  }, [])

  const visibleDiary = useMemo(
    () => diary.filter((d) => d.syncStatus !== 'deleted'),
    [diary],
  )

  const visibleTodos = useMemo(
    () => todos.filter((t) => t.syncStatus !== 'deleted'),
    [todos],
  )

  const pendingCount = useMemo(
    () =>
      diary.filter((d) => d.syncStatus === 'pending' || d.syncStatus === 'deleted').length +
      todos.filter((t) => t.syncStatus === 'pending' || t.syncStatus === 'deleted').length,
    [diary, todos],
  )

  const headerSyncStatus: HeaderSyncStatus = useMemo(() => {
    if (!isOnline) return 'offline'
    if (!user) return 'local'
    if (isSyncing) return 'syncing'
    if (pendingCount > 0 || syncError) return 'unsynced'
    return 'synced'
  }, [isOnline, user, isSyncing, pendingCount, syncError])

  const nowDate = getNowDateTime().date

  return {
    diary: visibleDiary,
    todos: visibleTodos,
    allTags,
    addCustomTag,
    user,
    authChecked,
    spreadsheetUrl,
    folderUrl,
    lastSyncedAt,
    isSyncing,
    isOnline,
    pendingCount,
    headerSyncStatus,
    syncError,
    clearSyncError: () => setSyncError(null),
    authNotice,
    clearAuthNotice: () => setAuthNotice(null),
    showFirstRecordTip: justCreatedFirstLocal && !user && !firstRecordTipDismissed,
    dismissFirstRecordTip,
    syncNow: () => syncWithServer(),
    loadYearIfConnected,
    connectGoogle,
    disconnectGoogle,
    addDiaryEntry,
    updateDiaryEntry,
    deleteDiaryEntry,
    addTodoItem,
    updateTodoItem,
    toggleTodoStatus,
    deleteTodoItem,
    convertDiaryToTodo,
    convertTodoToDiary,
    today: nowDate,
  }
}
