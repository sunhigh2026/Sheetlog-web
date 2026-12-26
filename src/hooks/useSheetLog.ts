import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AuthExpiredError,
  getValidTokenSession,
  logoutGoogleSession,
  startGoogleLogin,
} from '../services/authClient'
import {
  appendDiaryRow,
  appendTodoRow,
  classifySyncError,
  deleteDiaryRow,
  deleteTodoRow,
  fetchAllRemoteData,
  updateDiaryRow,
  updateTodoRow,
} from '../services/googleSheets'
import {
  clearSyncedEntriesOnDisconnect,
  loadCachedDiary,
  loadCachedTodos,
  loadDriveCacheIds,
  loadLastSyncedAt,
  loadSavedTags,
  loadWasConnected,
  saveCachedDiary,
  saveCachedTodos,
  saveLastSyncedAt,
  saveTags,
  saveWasConnected,
} from '../services/storage'
import type {
  AuthUser,
  DiaryEntry,
  DriveCacheIds,
  HeaderSyncStatus,
  MoodLevel,
  SyncError,
  TodoItem,
  TodoPriority,
  TodoStatus,
} from '../types/sheetlog'
import {
  calculateStreakDays,
  generateLocalId,
  getJapaneseWeekday,
  getYearFromDateString,
  sortDiaryEntriesDesc,
} from '../utils/date'

export interface PendingLocalMerge {
  localDiary: DiaryEntry[]
  localTodos: TodoItem[]
  remoteDiary: DiaryEntry[]
  remoteTodos: TodoItem[]
  remoteDriveIds: DriveCacheIds
}

export interface AddDiaryInput {
  date: string
  time: string
  mood: MoodLevel
  tags: string[]
  body: string
}

export interface AddTodoInput {
  createdAt: string
  priority: TodoPriority
  dueDate: string
  tags: string[]
  content: string
}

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
      message:
        'OAuth環境変数（GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / COOKIE_SECRET）が未設定のため連携できません。',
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

export function useSheetLog() {
  const initialAuthParamRef = useRef<string | null>(readInitialAuthParam())
  const [diary, setDiary] = useState<DiaryEntry[]>(() => sortDiaryEntriesDesc(loadCachedDiary()))
  const [todos, setTodos] = useState<TodoItem[]>(() => loadCachedTodos())
  const [customTags, setCustomTags] = useState<string[]>(() => loadSavedTags())
  const [driveIds, setDriveIds] = useState<DriveCacheIds>(() => loadDriveCacheIds())
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => loadLastSyncedAt())

  const [user, setUser] = useState<AuthUser | null>(null)
  const [authChecked, setAuthChecked] = useState(false)
  const [isSyncing, setIsSyncing] = useState(false)
  const [syncError, setSyncError] = useState<SyncError | null>(() =>
    getInitialSyncError(readInitialAuthParam()),
  )
  const [authNotice, setAuthNotice] = useState<string | null>(() =>
    getInitialAuthNotice(readInitialAuthParam()),
  )
  const [pendingMerge, setPendingMerge] = useState<PendingLocalMerge | null>(null)

  const diaryRef = useRef(diary)
  const todosRef = useRef(todos)
  const userRef = useRef(user)
  const syncingRef = useRef(false)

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
      if (d.syncState !== 'pending_delete') {
        d.tags.forEach((t) => set.add(t))
      }
    }
    for (const t of todos) {
      if (t.syncState !== 'pending_delete') {
        t.tags.forEach((tag) => set.add(tag))
      }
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

  const flushPendingOperations = useCallback(async () => {
    const currentDiary = diaryRef.current
    const currentTodos = todosRef.current

    for (const entry of currentDiary) {
      if (entry.syncState === 'pending_add') {
        const res = await appendDiaryRow(entry)
        setDiary((prev) =>
          prev.map((d) =>
            d.id === entry.id
              ? {
                  ...d,
                  spreadsheetId: res.spreadsheetId,
                  rowNumber: res.rowNumber,
                  originalSnapshot: res.snapshot,
                  syncState: 'synced',
                }
              : d,
          ),
        )
      } else if (entry.syncState === 'pending_update') {
        const res = await updateDiaryRow(entry)
        setDiary((prev) =>
          prev.map((d) =>
            d.id === entry.id
              ? {
                  ...d,
                  spreadsheetId: res.spreadsheetId,
                  rowNumber: res.rowNumber,
                  originalSnapshot: res.snapshot,
                  syncState: 'synced',
                }
              : d,
          ),
        )
      } else if (entry.syncState === 'pending_delete') {
        await deleteDiaryRow(entry)
        setDiary((prev) => prev.filter((d) => d.id !== entry.id))
      }
    }

    for (const item of currentTodos) {
      if (item.syncState === 'pending_add') {
        const res = await appendTodoRow(item)
        setTodos((prev) =>
          prev.map((t) =>
            t.id === item.id
              ? {
                  ...t,
                  rowNumber: res.rowNumber,
                  originalSnapshot: res.snapshot,
                  syncState: 'synced',
                }
              : t,
          ),
        )
      } else if (item.syncState === 'pending_update') {
        const res = await updateTodoRow(item)
        setTodos((prev) =>
          prev.map((t) =>
            t.id === item.id
              ? {
                  ...t,
                  rowNumber: res.rowNumber,
                  originalSnapshot: res.snapshot,
                  syncState: 'synced',
                }
              : t,
          ),
        )
      } else if (item.syncState === 'pending_delete') {
        await deleteTodoRow(item)
        setTodos((prev) => prev.filter((t) => t.id !== item.id))
      }
    }
  }, [])

  const syncWithGoogle = useCallback(
    async (options?: { checkLocalMerge?: boolean }) => {
      if (syncingRef.current) return
      if (!userRef.current) return

      syncingRef.current = true
      setIsSyncing(true)
      setSyncError(null)

      try {
        if (options?.checkLocalMerge) {
          const localDiary = diaryRef.current.filter((d) => d.syncState === 'local')
          const localTodos = todosRef.current.filter((t) => t.syncState === 'local')

          const remote = await fetchAllRemoteData()

          if (localDiary.length > 0 || localTodos.length > 0) {
            setPendingMerge({
              localDiary,
              localTodos,
              remoteDiary: sortDiaryEntriesDesc(remote.diary),
              remoteTodos: remote.todos,
              remoteDriveIds: remote.driveIds,
            })
            return
          }

          setDiary(sortDiaryEntriesDesc(remote.diary))
          setTodos(remote.todos)
          setDriveIds(remote.driveIds)
          const nowIso = new Date().toISOString()
          setLastSyncedAt(nowIso)
          saveLastSyncedAt(nowIso)
          return
        }

        // First flush any queued offline writes safely (append / targeted update)
        await flushPendingOperations()

        // Then fetch authoritative remote state from Google Sheets
        const remote = await fetchAllRemoteData()
        setDiary(sortDiaryEntriesDesc(remote.diary))
        setTodos(remote.todos)
        setDriveIds(remote.driveIds)

        const nowIso = new Date().toISOString()
        setLastSyncedAt(nowIso)
        saveLastSyncedAt(nowIso)
      } catch (err) {
        const classified = classifySyncError(err)
        setSyncError(classified)
        if (classified.kind === 'auth_expired') {
          setUser(null)
        }
      } finally {
        syncingRef.current = false
        setIsSyncing(false)
      }
    },
    [flushPendingOperations],
  )

  const resolveLocalMerge = useCallback(
    async (strategy: 'merge' | 'discard') => {
      if (!pendingMerge) return
      const snapshot = pendingMerge
      setPendingMerge(null)

      if (strategy === 'discard') {
        setDiary(snapshot.remoteDiary)
        setTodos(snapshot.remoteTodos)
        setDriveIds(snapshot.remoteDriveIds)
        const nowIso = new Date().toISOString()
        setLastSyncedAt(nowIso)
        saveLastSyncedAt(nowIso)
        return
      }

      // Safely append local trial items to Google Sheets (never overwrite existing data)
      syncingRef.current = true
      setIsSyncing(true)
      setSyncError(null)
      try {
        // Append oldest first so sheet chronological order stays tidy
        const orderedDiary = [...snapshot.localDiary].reverse()
        for (const entry of orderedDiary) {
          await appendDiaryRow(entry)
        }
        const orderedTodos = [...snapshot.localTodos].reverse()
        for (const item of orderedTodos) {
          await appendTodoRow(item)
        }

        const remote = await fetchAllRemoteData()
        setDiary(sortDiaryEntriesDesc(remote.diary))
        setTodos(remote.todos)
        setDriveIds(remote.driveIds)
        const nowIso = new Date().toISOString()
        setLastSyncedAt(nowIso)
        saveLastSyncedAt(nowIso)
      } catch (err) {
        setSyncError(classifySyncError(err))
      } finally {
        syncingRef.current = false
        setIsSyncing(false)
      }
    },
    [pendingMerge],
  )

  // Initial auth check + URL callback cleanup
  useEffect(() => {
    let active = true

    const authParam = initialAuthParamRef.current
    if (authParam) {
      const url = new URL(window.location.href)
      url.searchParams.delete('auth')
      window.history.replaceState({}, '', url.pathname + url.search + url.hash)
    }

    const bootstrap = async () => {
      try {
        const session = await getValidTokenSession()
        if (!active) return

        if (session) {
          setUser(session.user)
          userRef.current = session.user
          saveWasConnected(true)
          setAuthChecked(true)
          await syncWithGoogle({ checkLocalMerge: authParam === 'connected' || true })
        } else {
          setAuthChecked(true)
          if (loadWasConnected() && !authParam) {
            setSyncError({
              kind: 'auth_expired',
              message: 'Googleアカウントとの連携が切れています。設定から再連携してください。',
            })
          }
        }
      } catch (err) {
        if (!active) return
        setAuthChecked(true)
        if (err instanceof AuthExpiredError) {
          setSyncError({
            kind: 'auth_expired',
            message: err.message,
          })
        }
      }
    }

    bootstrap()
    return () => {
      active = false
    }
  }, [syncWithGoogle])

  // Auto-sync when coming back online
  useEffect(() => {
    const handleOnline = () => {
      if (userRef.current) {
        void syncWithGoogle()
      }
    }
    const handleOffline = () => {
      if (userRef.current) {
        setSyncError({
          kind: 'offline',
          message: 'オフラインです。記録は端末に保存され、オンライン復帰後に同期されます。',
        })
      }
    }
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [syncWithGoogle])

  const addDiaryEntry = useCallback(async (input: AddDiaryInput) => {
    const cleanedBody = input.body.trim()
    if (!cleanedBody) return

    const year = getYearFromDateString(input.date)
    const weekday = getJapaneseWeekday(input.date)
    const isConnected = Boolean(userRef.current)

    const newEntry: DiaryEntry = {
      id: generateLocalId('diary'),
      date: input.date,
      time: input.time,
      weekday,
      mood: input.mood,
      tags: input.tags,
      body: cleanedBody,
      year,
      syncState: isConnected ? 'pending_add' : 'local',
    }

    setDiary((prev) => sortDiaryEntriesDesc([newEntry, ...prev]))

    if (!isConnected) return

    setIsSyncing(true)
    setSyncError(null)
    try {
      const res = await appendDiaryRow(newEntry)
      setDiary((prev) =>
        prev.map((d) =>
          d.id === newEntry.id
            ? {
                ...d,
                spreadsheetId: res.spreadsheetId,
                rowNumber: res.rowNumber,
                originalSnapshot: res.snapshot,
                syncState: 'synced',
              }
            : d,
        ),
      )
      setDriveIds(loadDriveCacheIds())
      const nowIso = new Date().toISOString()
      setLastSyncedAt(nowIso)
      saveLastSyncedAt(nowIso)
    } catch (err) {
      const classified = classifySyncError(err)
      setSyncError(classified)
      if (classified.kind === 'auth_expired') setUser(null)
    } finally {
      setIsSyncing(false)
    }
  }, [])

  const updateDiaryEntry = useCallback(
    async (
      id: string,
      patch: { date: string; time: string; mood: MoodLevel; tags: string[]; body: string },
    ) => {
      const target = diaryRef.current.find((d) => d.id === id)
      if (!target) return

      const isConnected = Boolean(userRef.current)
      const nextSyncState = !isConnected
        ? 'local'
        : target.syncState === 'pending_add'
          ? 'pending_add'
          : 'pending_update'

      const updated: DiaryEntry = {
        ...target,
        date: patch.date,
        time: patch.time,
        weekday: getJapaneseWeekday(patch.date),
        mood: patch.mood,
        tags: patch.tags,
        body: patch.body.trim(),
        year: getYearFromDateString(patch.date),
        syncState: nextSyncState,
      }

      setDiary((prev) => sortDiaryEntriesDesc(prev.map((d) => (d.id === id ? updated : d))))

      if (!isConnected) return

      setIsSyncing(true)
      setSyncError(null)
      try {
        const res =
          nextSyncState === 'pending_add'
            ? await appendDiaryRow(updated)
            : await updateDiaryRow(updated)
        setDiary((prev) =>
          prev.map((d) =>
            d.id === id
              ? {
                  ...d,
                  spreadsheetId: res.spreadsheetId,
                  rowNumber: res.rowNumber,
                  originalSnapshot: res.snapshot,
                  syncState: 'synced',
                }
              : d,
          ),
        )
        setDriveIds(loadDriveCacheIds())
        const nowIso = new Date().toISOString()
        setLastSyncedAt(nowIso)
        saveLastSyncedAt(nowIso)
      } catch (err) {
        const classified = classifySyncError(err)
        setSyncError(classified)
        if (classified.kind === 'auth_expired') setUser(null)
      } finally {
        setIsSyncing(false)
      }
    },
    [],
  )

  const deleteDiaryEntry = useCallback(async (id: string) => {
    const target = diaryRef.current.find((d) => d.id === id)
    if (!target) return

    const isConnected = Boolean(userRef.current)
    if (!isConnected || target.syncState === 'local' || target.syncState === 'pending_add') {
      setDiary((prev) => prev.filter((d) => d.id !== id))
      return
    }

    setDiary((prev) =>
      prev.map((d) => (d.id === id ? { ...d, syncState: 'pending_delete' } : d)),
    )

    setIsSyncing(true)
    setSyncError(null)
    try {
      await deleteDiaryRow(target)
      setDiary((prev) => prev.filter((d) => d.id !== id))
      const nowIso = new Date().toISOString()
      setLastSyncedAt(nowIso)
      saveLastSyncedAt(nowIso)
    } catch (err) {
      const classified = classifySyncError(err)
      setSyncError(classified)
      if (classified.kind === 'auth_expired') setUser(null)
    } finally {
      setIsSyncing(false)
    }
  }, [])

  const addTodoItem = useCallback(async (input: AddTodoInput) => {
    const cleanedContent = input.content.trim()
    if (!cleanedContent) return

    const isConnected = Boolean(userRef.current)
    const newTodo: TodoItem = {
      id: generateLocalId('todo'),
      createdAt: input.createdAt,
      status: '未完了',
      priority: input.priority,
      dueDate: input.dueDate || 'なし',
      tags: input.tags,
      content: cleanedContent,
      syncState: isConnected ? 'pending_add' : 'local',
    }

    setTodos((prev) => [newTodo, ...prev])

    if (!isConnected) return

    setIsSyncing(true)
    setSyncError(null)
    try {
      const res = await appendTodoRow(newTodo)
      setTodos((prev) =>
        prev.map((t) =>
          t.id === newTodo.id
            ? {
                ...t,
                rowNumber: res.rowNumber,
                originalSnapshot: res.snapshot,
                syncState: 'synced',
              }
            : t,
        ),
      )
      setDriveIds(loadDriveCacheIds())
      const nowIso = new Date().toISOString()
      setLastSyncedAt(nowIso)
      saveLastSyncedAt(nowIso)
    } catch (err) {
      const classified = classifySyncError(err)
      setSyncError(classified)
      if (classified.kind === 'auth_expired') setUser(null)
    } finally {
      setIsSyncing(false)
    }
  }, [])

  const updateTodoItem = useCallback(
    async (
      id: string,
      patch: Partial<{
        status: TodoStatus
        priority: TodoPriority
        dueDate: string
        tags: string[]
        content: string
      }>,
    ) => {
      const target = todosRef.current.find((t) => t.id === id)
      if (!target) return

      const isConnected = Boolean(userRef.current)
      const nextSyncState = !isConnected
        ? 'local'
        : target.syncState === 'pending_add'
          ? 'pending_add'
          : 'pending_update'

      const updated: TodoItem = {
        ...target,
        status: patch.status ?? target.status,
        priority: patch.priority ?? target.priority,
        dueDate: patch.dueDate !== undefined ? patch.dueDate || 'なし' : target.dueDate,
        tags: patch.tags ?? target.tags,
        content: patch.content !== undefined ? patch.content.trim() : target.content,
        syncState: nextSyncState,
      }

      setTodos((prev) => prev.map((t) => (t.id === id ? updated : t)))

      if (!isConnected) return

      setIsSyncing(true)
      setSyncError(null)
      try {
        const res =
          nextSyncState === 'pending_add'
            ? await appendTodoRow(updated)
            : await updateTodoRow(updated)
        setTodos((prev) =>
          prev.map((t) =>
            t.id === id
              ? {
                  ...t,
                  rowNumber: res.rowNumber,
                  originalSnapshot: res.snapshot,
                  syncState: 'synced',
                }
              : t,
          ),
        )
        setDriveIds(loadDriveCacheIds())
        const nowIso = new Date().toISOString()
        setLastSyncedAt(nowIso)
        saveLastSyncedAt(nowIso)
      } catch (err) {
        const classified = classifySyncError(err)
        setSyncError(classified)
        if (classified.kind === 'auth_expired') setUser(null)
      } finally {
        setIsSyncing(false)
      }
    },
    [],
  )

  const toggleTodoStatus = useCallback(
    async (id: string) => {
      const target = todosRef.current.find((t) => t.id === id)
      if (!target) return
      const nextStatus: TodoStatus = target.status === '完了' ? '未完了' : '完了'
      await updateTodoItem(id, { status: nextStatus })
    },
    [updateTodoItem],
  )

  const deleteTodoItem = useCallback(async (id: string) => {
    const target = todosRef.current.find((t) => t.id === id)
    if (!target) return

    const isConnected = Boolean(userRef.current)
    if (!isConnected || target.syncState === 'local' || target.syncState === 'pending_add') {
      setTodos((prev) => prev.filter((t) => t.id !== id))
      return
    }

    setTodos((prev) =>
      prev.map((t) => (t.id === id ? { ...t, syncState: 'pending_delete' } : t)),
    )

    setIsSyncing(true)
    setSyncError(null)
    try {
      await deleteTodoRow(target)
      setTodos((prev) => prev.filter((t) => t.id !== id))
      const nowIso = new Date().toISOString()
      setLastSyncedAt(nowIso)
      saveLastSyncedAt(nowIso)
    } catch (err) {
      const classified = classifySyncError(err)
      setSyncError(classified)
      if (classified.kind === 'auth_expired') setUser(null)
    } finally {
      setIsSyncing(false)
    }
  }, [])

  const connectGoogle = useCallback(() => {
    startGoogleLogin()
  }, [])

  const disconnectGoogle = useCallback(async () => {
    await logoutGoogleSession()
    clearSyncedEntriesOnDisconnect()
    setUser(null)
    userRef.current = null
    setDiary([])
    setTodos([])
    setDriveIds({ diaryFiles: {} })
    setLastSyncedAt(null)
    setSyncError(null)
    setPendingMerge(null)
  }, [])

  const visibleDiary = useMemo(
    () => diary.filter((d) => d.syncState !== 'pending_delete'),
    [diary],
  )

  const visibleTodos = useMemo(
    () => todos.filter((t) => t.syncState !== 'pending_delete'),
    [todos],
  )

  const streakDays = useMemo(() => calculateStreakDays(visibleDiary), [visibleDiary])

  const hasUnsynced = useMemo(
    () =>
      diary.some((d) => d.syncState !== 'synced' && d.syncState !== 'local') ||
      todos.some((t) => t.syncState !== 'synced' && t.syncState !== 'local'),
    [diary, todos],
  )

  const headerSyncStatus: HeaderSyncStatus = useMemo(() => {
    if (!user) return 'local'
    if (isSyncing) return 'syncing'
    if (hasUnsynced || syncError) return 'unsynced'
    return 'synced'
  }, [user, isSyncing, hasUnsynced, syncError])

  return {
    diary: visibleDiary,
    todos: visibleTodos,
    allTags,
    addCustomTag,
    streakDays,
    user,
    authChecked,
    driveIds,
    lastSyncedAt,
    isSyncing,
    headerSyncStatus,
    syncError,
    clearSyncError: () => setSyncError(null),
    authNotice,
    clearAuthNotice: () => setAuthNotice(null),
    pendingMerge,
    resolveLocalMerge,
    syncNow: () => syncWithGoogle(),
    connectGoogle,
    disconnectGoogle,
    addDiaryEntry,
    updateDiaryEntry,
    deleteDiaryEntry,
    addTodoItem,
    updateTodoItem,
    toggleTodoStatus,
    deleteTodoItem,
  }
}
