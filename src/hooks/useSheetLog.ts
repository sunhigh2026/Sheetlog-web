import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  clearAllLocalData,
  loadCachedDiary,
  loadCachedTodos,
  loadFirstRecordTipDismissed,
  loadFolderUrl,
  loadGuestMode,
  loadLastEmail,
  loadLastSyncedAt,
  loadSavedTags,
  loadSpreadsheetUrl,
  loadWasConnected,
  saveCachedDiary,
  saveCachedTodos,
  saveFirstRecordTipDismissed,
  saveFolderUrl,
  saveGuestMode,
  saveLastEmail,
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
import {
  computeStillPendingIds,
  mergeYearDiary,
  mergeYearTodos,
  type PushedRecordVersion,
} from '../services/syncMerge'
import { getCurrentLang } from '../i18n/I18nContext'
import { trackEvent } from '../utils/analytics'
import {
  DEFAULT_TAGS,
  DIARY_SHEET_TITLE,
  TODO_SHEET_TITLE,
  type AuthUser,
  type DiaryEntry,
  type HeaderSyncStatus,
  type MoodLevel,
  type SyncError,
  type SyncRecord,
  type TodoItem,
  type TodoPriority,
  type TodoRepeat,
  type TodoStatus,
} from '../types/sheetlog'
import {
  generateUuid,
  getJapaneseWeekday,
  getNextRepeatDate,
  getNowDateTime,
  getTodayDateString,
  getYearFromDateString,
  sortDiaryEntriesDesc,
  splitCreatedAt,
} from '../utils/date'
import {
  cleanTagName,
  computeTagUsageCounts,
  getTopFrequentTags,
  replaceTagInList,
} from '../utils/tags'

export interface AddDiaryInput {
  date: string
  time: string
  mood: MoodLevel | null
  tags: string[]
  body: string
}

export interface AddTodoInput {
  createdAt: string
  priority?: TodoPriority | null
  dueDate?: string | null
  repeat?: TodoRepeat | null
  tags: string[]
  content: string
}

const FOCUS_SYNC_COOLDOWN_MS = 5 * 60 * 1000
const PUSH_DEBOUNCE_MS = 1500
const MAX_PUSH_BATCH_SIZE = 200
const DAY_CHECK_INTERVAL_MS = 60_000

function readInitialAuthParam(): string | null {
  if (typeof window === 'undefined') return null
  return new URL(window.location.href).searchParams.get('auth')
}

function getInitialAuthNotice(param: string | null): string | null {
  if (param === 'cancelled') {
    return getCurrentLang() === 'en'
      ? 'Google sign-in was canceled. You can keep using guest mode.'
      : 'Googleログインがキャンセルされました。ローカルモードのまま利用できます。'
  }
  return null
}

function getInitialSyncError(param: string | null): SyncError | null {
  const isEn = getCurrentLang() === 'en'
  if (param === 'misconfigured') {
    return {
      kind: 'auth_unavailable',
      message: isEn
        ? 'Google sign-in is temporarily unavailable. Your entries stay on this device — please try again shortly.'
        : 'ただいまGoogle連携を利用できません。記録はこの端末に残りますので、少し待ってからお試しください。',
    }
  }
  if (param && param !== 'connected' && param !== 'cancelled') {
    return {
      kind: 'auth_expired',
      message: isEn
        ? 'Could not complete Google sign-in. Please try again.'
        : 'Google認証を完了できませんでした。もう一度お試しください。',
    }
  }
  return null
}

export function useSheetLog() {
  const [today, setToday] = useState<string>(() => getTodayDateString())
  const currentYear = getYearFromDateString(today)

  const [diary, setDiary] = useState<DiaryEntry[]>(() => sortDiaryEntriesDesc(loadCachedDiary()))
  const [todos, setTodos] = useState<TodoItem[]>(() => loadCachedTodos())
  const [customTags, setCustomTags] = useState<string[]>(() => loadSavedTags())
  const [spreadsheetUrl, setSpreadsheetUrl] = useState<string | null>(() => loadSpreadsheetUrl())
  const [folderUrl, setFolderUrl] = useState<string | null>(() => loadFolderUrl())
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => loadLastSyncedAt())

  const [user, setUser] = useState<AuthUser | null>(null)
  const [authChecked, setAuthChecked] = useState(false)
  const [guestMode, setGuestMode] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const modeParam = new URL(window.location.href).searchParams.get('mode')
      if (modeParam === 'guest') {
        saveGuestMode(true)
        return true
      }
    }
    return loadGuestMode()
  })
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
  const [hasLegacyTabs, setHasLegacyTabs] = useState(false)

  const diaryRef = useRef(diary)
  const todosRef = useRef(todos)
  const customTagsRef = useRef(customTags)
  const tagsDirtyRef = useRef(false)
  const userRef = useRef(user)
  const spreadsheetUrlRef = useRef(spreadsheetUrl)
  const currentYearRef = useRef(currentYear)
  const syncingRef = useRef(false)
  const queuedSyncRef = useRef<{ year?: number } | null>(null)
  const syncWithServerRef = useRef<
    ((options?: { year?: number; respectCooldown?: boolean }) => Promise<boolean>) | null
  >(null)
  const lastAutoSyncAtRef = useRef(0)
  const pushTimerRef = useRef<number | null>(null)
  const loadedYearsRef = useRef<Set<number>>(new Set())
  const availableYearsRef = useRef<Set<number>>(new Set())
  const prevYearPrefetchedRef = useRef<Set<number>>(new Set())
  const firstSetupTrackedRef = useRef(false)
  const togglingTodoIdsRef = useRef<Set<string>>(new Set())
  const repeatSpawnMapRef = useRef<Map<string, string>>(new Map())

  useEffect(() => {
    diaryRef.current = diary
    saveCachedDiary(diary)
  }, [diary])

  useEffect(() => {
    todosRef.current = todos
    saveCachedTodos(todos)
  }, [todos])

  useEffect(() => {
    customTagsRef.current = customTags
    if (tagsDirtyRef.current) {
      tagsDirtyRef.current = false
      saveTags(customTags)
    }
  }, [customTags])

  useEffect(() => {
    userRef.current = user
  }, [user])

  useEffect(() => {
    spreadsheetUrlRef.current = spreadsheetUrl
  }, [spreadsheetUrl])

  useEffect(() => {
    currentYearRef.current = currentYear
  }, [currentYear])

  // Refresh reactive `today` / `currentYear` across midnight
  useEffect(() => {
    const refreshDay = () => {
      setToday((prev) => {
        const next = getTodayDateString()
        return next === prev ? prev : next
      })
    }
    const timer = window.setInterval(refreshDay, DAY_CHECK_INTERVAL_MS)
    window.addEventListener('focus', refreshDay)
    document.addEventListener('visibilitychange', refreshDay)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refreshDay)
      document.removeEventListener('visibilitychange', refreshDay)
    }
  }, [])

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

  const tagUsageCounts = useMemo(
    () => computeTagUsageCounts(diary, todos),
    [diary, todos],
  )

  const topTags = useMemo(
    () => getTopFrequentTags(allTags, tagUsageCounts, 5),
    [allTags, tagUsageCounts],
  )

  const addCustomTag = useCallback((tag: string): boolean => {
    const cleaned = cleanTagName(tag)
    if (!cleaned) return false
    const existingSet = new Set<string>(customTagsRef.current)
    for (const d of diaryRef.current) {
      if (d.syncStatus !== 'deleted') d.tags.forEach((t) => existingSet.add(t))
    }
    for (const t of todosRef.current) {
      if (t.syncStatus !== 'deleted') t.tags.forEach((itemTag) => existingSet.add(itemTag))
    }
    if (existingSet.has(cleaned)) return false
    tagsDirtyRef.current = true
    setCustomTags((prev) => (prev.includes(cleaned) ? prev : [...prev, cleaned]))
    return true
  }, [])

  const applyServerPayload = useCallback(
    (
      payload: Awaited<ReturnType<typeof pullYearFromServer>>,
      pushedVersions: Map<string, PushedRecordVersion>,
    ) => {
      const { diary: remoteDiary, todos: remoteTodos } = splitSyncRecords(payload.records)
      const remotePrevTodos =
        payload.prevYear !== undefined && payload.prevYearIncompleteTodos !== undefined
          ? splitSyncRecords(payload.prevYearIncompleteTodos).todos
          : undefined
      const stillPendingDiary = computeStillPendingIds(diaryRef.current, pushedVersions)
      const stillPendingTodos = computeStillPendingIds(todosRef.current, pushedVersions)

      setDiary((prev) =>
        mergeYearDiary(prev, payload.year, remoteDiary, pushedVersions, stillPendingDiary),
      )
      const isGlobalTodoSource = Boolean(payload.todoSpreadsheetId || payload.todoSpreadsheetUrl)
      setTodos((prev) =>
        mergeYearTodos(
          prev,
          payload.year,
          remoteTodos,
          pushedVersions,
          stillPendingTodos,
          payload.prevYear,
          remotePrevTodos,
          isGlobalTodoSource,
        ),
      )

      if (
        payload.createdNewSpreadsheet &&
        !spreadsheetUrlRef.current &&
        !firstSetupTrackedRef.current
      ) {
        firstSetupTrackedRef.current = true
        trackEvent('first_setup_complete')
      }
      if (
        payload.spreadsheetUrl &&
        (payload.year === currentYearRef.current || !spreadsheetUrlRef.current)
      ) {
        setSpreadsheetUrl(payload.spreadsheetUrl)
        saveSpreadsheetUrl(payload.spreadsheetUrl)
      }
      if (payload.folderUrl) {
        setFolderUrl(payload.folderUrl)
        saveFolderUrl(payload.folderUrl)
      }
      setLastSyncedAt(payload.syncedAt)
      saveLastSyncedAt(payload.syncedAt)
      if (payload.year === currentYearRef.current) {
        setHasLegacyTabs(Boolean(payload.hasLegacyTabs))
      }
      loadedYearsRef.current.add(payload.year)
      if (Array.isArray(payload.availableYears)) {
        availableYearsRef.current = new Set(payload.availableYears)
      }
      lastAutoSyncAtRef.current = Date.now()

      // Non-blocking, strictly read-only prefetch of previous year for the "On This Day" card.
      // Never runs if Logpia (year - 1) does not exist in Drive (zero empty files created).
      if (payload.year === currentYearRef.current) {
        const prevYear = payload.year - 1
        if (
          availableYearsRef.current.has(prevYear) &&
          !loadedYearsRef.current.has(prevYear) &&
          !prevYearPrefetchedRef.current.has(prevYear) &&
          userRef.current &&
          (typeof navigator === 'undefined' || navigator.onLine)
        ) {
          const fetchEmail = userRef.current.email
          prevYearPrefetchedRef.current.add(prevYear)
          void pullYearFromServer(prevYear, false)
            .then((prevPayload) => {
              if (!userRef.current || userRef.current.email !== fetchEmail) return
              const { diary: remotePrevDiary } = splitSyncRecords(prevPayload.records)
              const pendingDiary = computeStillPendingIds(diaryRef.current, new Map())
              setDiary((prev) =>
                mergeYearDiary(prev, prevYear, remotePrevDiary, new Map(), pendingDiary),
              )
              loadedYearsRef.current.add(prevYear)
            })
            .catch(() => {
              // Allow retry on subsequent sync/online recovery if transient fetch fails
              if (userRef.current?.email === fetchEmail) {
                prevYearPrefetchedRef.current.delete(prevYear)
              }
            })
        }
      }

      // If any item was edited mid-flight or left in another batch, queue a follow-up push
      if (stillPendingDiary.size > 0 || stillPendingTodos.size > 0) {
        queuedSyncRef.current = queuedSyncRef.current ?? { year: payload.year }
      }
    },
    [],
  )

  const syncWithServer = useCallback(
    async (options?: { year?: number; respectCooldown?: boolean }): Promise<boolean> => {
      if (syncingRef.current) {
        if (!options?.respectCooldown) {
          queuedSyncRef.current = { year: options?.year }
        }
        return false
      }
      if (!userRef.current) return false
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsOnline(false)
        return false
      }

      if (
        options?.respectCooldown &&
        Date.now() - lastAutoSyncAtRef.current < FOCUS_SYNC_COOLDOWN_MS
      ) {
        return false
      }

      const targetYear = options?.year ?? currentYearRef.current
      const includePrevYearTodos = targetYear === currentYearRef.current
      syncingRef.current = true
      setIsSyncing(true)
      setSyncError(null)
      let succeeded = false

      try {
        const allChanges: SyncRecord[] = [
          ...diaryRef.current
            .filter((d) => d.syncStatus === 'pending' || d.syncStatus === 'deleted')
            .map(diaryToSyncRecord),
          ...todosRef.current
            .filter((t) => t.syncStatus === 'pending' || t.syncStatus === 'deleted')
            .map(todoToSyncRecord),
        ]

        const batch = allChanges.slice(0, MAX_PUSH_BATCH_SIZE)
        if (allChanges.length > MAX_PUSH_BATCH_SIZE) {
          queuedSyncRef.current = { year: targetYear }
        }

        const pushedVersions = new Map<string, PushedRecordVersion>()
        for (const record of batch) {
          pushedVersions.set(record.id, {
            updatedAt: record.updatedAt,
            syncStatus: record.syncStatus,
          })
        }

        const payload =
          batch.length > 0
            ? await pushBatchToServer(targetYear, batch, includePrevYearTodos, getCurrentLang())
            : await pullYearFromServer(targetYear, includePrevYearTodos)

        applyServerPayload(payload, pushedVersions)
        succeeded = true
      } catch (err) {
        const classified = classifySyncError(err)
        if (classified.kind === 'schema_mismatch') {
          const match = classified.fileName?.match(/(\d{4})$/)
          const errorYear = match ? Number(match[1]) : targetYear
          setSyncError({ ...classified, year: errorYear })
          queuedSyncRef.current = null
        } else {
          setSyncError(classified)
        }
        if (classified.kind === 'auth_expired') {
          setUser(null)
          userRef.current = null
        }
      } finally {
        syncingRef.current = false
        setIsSyncing(false)
        if (
          succeeded &&
          queuedSyncRef.current &&
          userRef.current &&
          (typeof navigator === 'undefined' || navigator.onLine)
        ) {
          const next = queuedSyncRef.current
          queuedSyncRef.current = null
          window.setTimeout(() => {
            void syncWithServerRef.current?.(next)
          }, 50)
        }
      }

      return succeeded
    },
    [applyServerPayload],
  )

  useEffect(() => {
    syncWithServerRef.current = syncWithServer
  }, [syncWithServer])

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
      try {
        const me = await fetchAuthMe()
        if (!active) return

        if (me.authenticated && me.user) {
          const previousEmail = loadLastEmail()
          const switchedAccount =
            Boolean(previousEmail && me.user.email) && previousEmail !== me.user.email
          if (switchedAccount) {
            clearAllLocalData()
            diaryRef.current = []
            setDiary([])
            todosRef.current = []
            setTodos([])
            tagsDirtyRef.current = false
            customTagsRef.current = DEFAULT_TAGS
            setCustomTags(DEFAULT_TAGS)
            spreadsheetUrlRef.current = null
            setSpreadsheetUrl(null)
            setFolderUrl(null)
            setLastSyncedAt(null)
            setHasLegacyTabs(false)
            loadedYearsRef.current.clear()
            availableYearsRef.current.clear()
            prevYearPrefetchedRef.current.clear()
          }
          if (me.user.email) {
            saveLastEmail(me.user.email)
          }
          setUser(me.user)
          userRef.current = me.user
          saveWasConnected(true)
          saveGuestMode(false)
          setGuestMode(false)
          setAuthChecked(true)
          // Automatically uploads (merges) any pending local trial records (same account / first-time guest) and pulls latest
          await syncWithServer({ year: currentYearRef.current })
        } else {
          if (me.expired || (loadWasConnected() && !authParam)) {
            setSyncError({
              kind: 'auth_expired',
              message:
                getCurrentLang() === 'en'
                  ? 'Your Google session expired. Please reconnect in Settings.'
                  : 'Googleアカウントの認証が切れました。設定から再連携してください。',
            })
          }
        }
      } catch {
        // Ensure unexpected bootstrap errors never trap the user on a loading screen
      } finally {
        if (active) {
          setAuthChecked(true)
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
  }, [syncWithServer])

  // Auto-sync on online, focus, and visibilitychange (5m cooldown)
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

      const entryYear = getYearFromDateString(input.date)
      const entry: DiaryEntry = {
        id: generateUuid(),
        type: 'diary',
        date: input.date,
        time: input.time,
        weekday: getJapaneseWeekday(input.date),
        mood: input.mood,
        tags: input.tags,
        body: cleanedBody,
        year: entryYear,
        updatedAt: new Date().toISOString(),
        syncStatus: 'pending',
        sheetYear: entryYear,
        sheetTab: DIARY_SHEET_TITLE,
      }

      setDiary((prev) => sortDiaryEntriesDesc([entry, ...prev]))
      trackEvent('log_submit')
      scheduleDebouncedPush()
    },
    [maybeShowFirstLocalTip, scheduleDebouncedPush],
  )

  const updateDiaryEntry = useCallback(
    async (
      id: string,
      patch: {
        date: string
        time: string
        mood: MoodLevel | null
        tags: string[]
        body: string
        dateUnknown?: boolean
      },
    ) => {
      const nowIso = new Date().toISOString()
      const isConnected = Boolean(userRef.current)

      setDiary((prev) => {
        const existing = prev.find((d) => d.id === id)
        if (!existing) return prev

        const dateUnknown = Boolean(patch.dateUnknown || !patch.date)
        const existingYear = existing.sheetYear ?? existing.year
        const nextYear = dateUnknown ? existingYear : getYearFromDateString(patch.date)

        // Cross-year edit while connected: mark old-year row deleted and create a fresh UUID in the new year
        if (isConnected && existingYear !== nextYear) {
          const tombstone: DiaryEntry = {
            ...existing,
            updatedAt: nowIso,
            syncStatus: 'deleted',
            sheetYear: existingYear,
            sheetTab: existing.sheetTab ?? DIARY_SHEET_TITLE,
          }
          const movedEntry: DiaryEntry = {
            id: generateUuid(),
            type: 'diary',
            date: dateUnknown ? '' : patch.date,
            time: dateUnknown ? '' : patch.time,
            ...(dateUnknown ? { dateUnknown: true } : {}),
            weekday: dateUnknown ? '' : getJapaneseWeekday(patch.date),
            mood: patch.mood,
            tags: patch.tags,
            body: patch.body.trim(),
            year: nextYear,
            updatedAt: nowIso,
            syncStatus: 'pending',
            sheetYear: nextYear,
            sheetTab: DIARY_SHEET_TITLE,
          }
          return sortDiaryEntriesDesc([
            movedEntry,
            ...prev.map((d) => (d.id === id ? tombstone : d)),
          ])
        }

        // Backfill a new UUID while keeping sheetRowNumber and originalBody so Worker safely updates the original empty-ID row
        const nextId = existing.missingSheetId ? generateUuid() : existing.id
        return sortDiaryEntriesDesc(
          prev.map((d) =>
            d.id === id
              ? {
                  ...d,
                  id: nextId,
                  date: dateUnknown ? '' : patch.date,
                  time: dateUnknown ? '' : patch.time,
                  dateUnknown: dateUnknown || undefined,
                  weekday: dateUnknown ? '' : getJapaneseWeekday(patch.date),
                  mood: patch.mood,
                  tags: patch.tags,
                  body: patch.body.trim(),
                  year: nextYear,
                  updatedAt: nowIso,
                  syncStatus: 'pending',
                  sheetYear: existingYear,
                  sheetTab: d.sheetTab ?? DIARY_SHEET_TITLE,
                  missingSheetId: false,
                  originalBody: d.originalBody ?? (d.missingSheetId ? d.body : undefined),
                }
              : d,
          ),
        )
      })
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

      const todoYear = input.createdAt
        ? getYearFromDateString(input.createdAt)
        : currentYearRef.current

      const todo: TodoItem = {
        id: generateUuid(),
        type: 'todo',
        createdAt: input.createdAt,
        status: '未完了',
        priority: input.priority ?? null,
        dueDate: input.dueDate ?? null,
        completedAt: null,
        repeat: input.repeat ?? null,
        tags: input.tags,
        content: cleanedContent,
        updatedAt: new Date().toISOString(),
        syncStatus: 'pending',
        sheetYear: todoYear,
        sheetTab: TODO_SHEET_TITLE,
      }

      setTodos((prev) => [todo, ...prev])
      trackEvent('todo_create')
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
        completedAt: string | null
        repeat: TodoRepeat | null
        tags: string[]
        content: string
      }>,
      overrideNextId?: string,
    ) => {
      const now = getNowDateTime()
      const nowIso = now.iso
      setTodos((prev) =>
        prev.map((t) => {
          if (t.id !== id) return t
          const nextId = overrideNextId ?? (t.missingSheetId ? generateUuid() : t.id)
          const nextStatus = patch.status ?? t.status
          let nextCompletedAt: string | null
          if (patch.completedAt !== undefined) {
            nextCompletedAt = nextStatus === '完了' ? patch.completedAt : null
          } else if (nextStatus === '未完了') {
            nextCompletedAt = null
          } else if (t.status !== '完了' && nextStatus === '完了') {
            nextCompletedAt = now.createdAt
          } else {
            nextCompletedAt = t.completedAt ?? null
          }
          return {
            ...t,
            id: nextId,
            status: nextStatus,
            priority: patch.priority !== undefined ? patch.priority : t.priority,
            dueDate: patch.dueDate !== undefined ? patch.dueDate : t.dueDate,
            completedAt: nextCompletedAt,
            repeat: patch.repeat !== undefined ? patch.repeat : (t.repeat ?? null),
            tags: patch.tags ?? t.tags,
            content: patch.content !== undefined ? patch.content.trim() : t.content,
            updatedAt: nowIso,
            syncStatus: 'pending',
            sheetYear:
              t.sheetYear ??
              (t.createdAt ? getYearFromDateString(t.createdAt) : currentYearRef.current),
            sheetTab: t.sheetTab ?? TODO_SHEET_TITLE,
            missingSheetId: false,
            originalBody: t.originalBody ?? (t.missingSheetId ? t.content : undefined),
          }
        }),
      )
      scheduleDebouncedPush()
    },
    [scheduleDebouncedPush],
  )

  const toggleTodoStatus = useCallback(
    async (
      id: string,
    ): Promise<{
      nextId: string
      previousStatus: TodoStatus
      nextStatus: TodoStatus
      spawnedNextId?: string | null
      spawnedDueDate?: string | null
    } | null> => {
      if (togglingTodoIdsRef.current.has(id)) return null
      const target = todosRef.current.find((t) => t.id === id)
      if (!target) return null

      togglingTodoIdsRef.current.add(id)
      try {
        const previousStatus = target.status
        const nextStatus: TodoStatus = previousStatus === '完了' ? '未完了' : '完了'
        const nextId = target.missingSheetId ? generateUuid() : target.id
        const now = getNowDateTime()
        const nowIso = now.iso

        if (nextStatus === '完了') {
          const completedAt = now.createdAt
          let spawnedTodo: TodoItem | null = null
          if (target.repeat) {
            const baseDate = target.dueDate || now.date
            const nextDueDate = getNextRepeatDate(baseDate, target.repeat)
            const nextCreatedAt = now.createdAt
            spawnedTodo = {
              id: generateUuid(),
              type: 'todo',
              createdAt: nextCreatedAt,
              status: '未完了',
              priority: target.priority ?? null,
              dueDate: nextDueDate,
              completedAt: null,
              repeat: target.repeat,
              tags: [...target.tags],
              content: target.content,
              updatedAt: nowIso,
              syncStatus: 'pending',
              sheetYear: getYearFromDateString(nextCreatedAt),
              sheetTab: target.sheetTab ?? TODO_SHEET_TITLE,
            }
            repeatSpawnMapRef.current.set(nextId, spawnedTodo.id)
          }

          const updated = todosRef.current.map((t) => {
            if (t.id !== id) return t
            return {
              ...t,
              id: nextId,
              status: '完了' as TodoStatus,
              completedAt,
              updatedAt: nowIso,
              syncStatus: 'pending' as const,
              sheetYear:
                t.sheetYear ??
                (t.createdAt ? getYearFromDateString(t.createdAt) : currentYearRef.current),
              sheetTab: t.sheetTab ?? TODO_SHEET_TITLE,
              missingSheetId: false,
              originalBody: t.originalBody ?? (t.missingSheetId ? t.content : undefined),
            }
          })
          const nextTodos =
            spawnedTodo && !updated.some((t) => t.id === spawnedTodo!.id)
              ? [spawnedTodo, ...updated]
              : updated
          todosRef.current = nextTodos
          setTodos(nextTodos)
          scheduleDebouncedPush()
          trackEvent('todo_toggle')
          return {
            nextId,
            previousStatus,
            nextStatus,
            spawnedNextId: spawnedTodo?.id ?? null,
            spawnedDueDate: spawnedTodo?.dueDate ?? null,
          }
        }

        // Reopening: clear completedAt, and if this item just spawned a next occurrence in this session, remove it cleanly
        const spawnedIdToRemove = repeatSpawnMapRef.current.get(id) ?? null
        if (spawnedIdToRemove) {
          repeatSpawnMapRef.current.delete(id)
        }
        const isConnected = Boolean(userRef.current)
        const spawnedTarget = spawnedIdToRemove
          ? todosRef.current.find((t) => t.id === spawnedIdToRemove)
          : undefined
        const shouldRemoveDirectly = Boolean(
          spawnedTarget && (!isConnected || spawnedTarget.syncStatus === 'pending'),
        )

        const mapped = todosRef.current.map((t) => {
          if (t.id === id) {
            return {
              ...t,
              id: nextId,
              status: '未完了' as TodoStatus,
              completedAt: null,
              updatedAt: nowIso,
              syncStatus: 'pending' as const,
              sheetYear:
                t.sheetYear ??
                (t.createdAt ? getYearFromDateString(t.createdAt) : currentYearRef.current),
              sheetTab: t.sheetTab ?? TODO_SHEET_TITLE,
              missingSheetId: false,
              originalBody: t.originalBody ?? (t.missingSheetId ? t.content : undefined),
            }
          }
          if (
            spawnedIdToRemove &&
            t.id === spawnedIdToRemove &&
            !shouldRemoveDirectly &&
            isConnected
          ) {
            return {
              ...t,
              updatedAt: nowIso,
              syncStatus: 'deleted' as const,
            }
          }
          return t
        })
        const nextTodos =
          spawnedIdToRemove && shouldRemoveDirectly
            ? mapped.filter((t) => t.id !== spawnedIdToRemove)
            : mapped
        todosRef.current = nextTodos
        setTodos(nextTodos)
        scheduleDebouncedPush()
        trackEvent('todo_toggle')
        return { nextId, previousStatus, nextStatus }
      } finally {
        togglingTodoIdsRef.current.delete(id)
      }
    },
    [scheduleDebouncedPush],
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
      const createdAt =
        entry.dateUnknown || !entry.date
          ? getNowDateTime().createdAt
          : entry.time
            ? `${entry.date} ${entry.time}`
            : entry.date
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
      const { date, time } =
        item.dateUnknown || !item.createdAt
          ? getNowDateTime()
          : splitCreatedAt(item.createdAt)
      await addDiaryEntry({
        date,
        time,
        mood: null,
        tags: item.tags,
        body: item.content,
      })
      await deleteTodoItem(item.id)
    },
    [addDiaryEntry, deleteTodoItem],
  )

  const reorderTags = useCallback((nextOrder: string[]) => {
    const cleaned = Array.from(new Set(nextOrder.map(cleanTagName).filter(Boolean)))
    tagsDirtyRef.current = true
    setCustomTags(cleaned)
  }, [])

  const renameTag = useCallback(
    (oldTag: string, nextRaw: string): boolean => {
      const newTag = cleanTagName(nextRaw)
      if (!newTag || newTag === oldTag) return false

      tagsDirtyRef.current = true
      setCustomTags((prev) => {
        const base = Array.from(
          new Set([
            ...prev,
            ...diaryRef.current
              .filter((d) => d.syncStatus !== 'deleted')
              .flatMap((d) => d.tags),
            ...todosRef.current
              .filter((t) => t.syncStatus !== 'deleted')
              .flatMap((t) => t.tags),
          ]),
        )
        return replaceTagInList(base, oldTag, newTag)
      })

      const nowIso = new Date().toISOString()
      let touched = false

      if (diaryRef.current.some((d) => d.syncStatus !== 'deleted' && d.tags.includes(oldTag))) {
        touched = true
        setDiary((prev) =>
          prev.map((d) =>
            d.syncStatus !== 'deleted' && d.tags.includes(oldTag)
              ? {
                  ...d,
                  tags: replaceTagInList(d.tags, oldTag, newTag),
                  updatedAt: nowIso,
                  syncStatus: 'pending',
                }
              : d,
          ),
        )
      }

      if (todosRef.current.some((t) => t.syncStatus !== 'deleted' && t.tags.includes(oldTag))) {
        touched = true
        setTodos((prev) =>
          prev.map((t) =>
            t.syncStatus !== 'deleted' && t.tags.includes(oldTag)
              ? {
                  ...t,
                  tags: replaceTagInList(t.tags, oldTag, newTag),
                  updatedAt: nowIso,
                  syncStatus: 'pending',
                }
              : t,
          ),
        )
      }

      if (touched) {
        scheduleDebouncedPush()
      }
      return true
    },
    [scheduleDebouncedPush],
  )

  const deleteTag = useCallback(
    (targetTag: string) => {
      tagsDirtyRef.current = true
      setCustomTags((prev) => {
        const base = Array.from(
          new Set([
            ...prev,
            ...diaryRef.current
              .filter((d) => d.syncStatus !== 'deleted')
              .flatMap((d) => d.tags),
            ...todosRef.current
              .filter((t) => t.syncStatus !== 'deleted')
              .flatMap((t) => t.tags),
          ]),
        )
        return base.filter((t) => t !== targetTag)
      })

      const nowIso = new Date().toISOString()
      let touched = false

      if (diaryRef.current.some((d) => d.syncStatus !== 'deleted' && d.tags.includes(targetTag))) {
        touched = true
        setDiary((prev) =>
          prev.map((d) =>
            d.syncStatus !== 'deleted' && d.tags.includes(targetTag)
              ? {
                  ...d,
                  tags: d.tags.filter((t) => t !== targetTag),
                  updatedAt: nowIso,
                  syncStatus: 'pending',
                }
              : d,
          ),
        )
      }

      if (todosRef.current.some((t) => t.syncStatus !== 'deleted' && t.tags.includes(targetTag))) {
        touched = true
        setTodos((prev) =>
          prev.map((t) =>
            t.syncStatus !== 'deleted' && t.tags.includes(targetTag)
              ? {
                  ...t,
                  tags: t.tags.filter((tag) => tag !== targetTag),
                  updatedAt: nowIso,
                  syncStatus: 'pending',
                }
              : t,
          ),
        )
      }

      if (touched) {
        scheduleDebouncedPush()
      }
    },
    [scheduleDebouncedPush],
  )

  const connectGoogle = useCallback(() => {
    startGoogleLogin()
  }, [])

  const enterGuestMode = useCallback(() => {
    saveGuestMode(true)
    setGuestMode(true)
  }, [])

  /**
   * Shared-PC safe logout: revokes Google session via Worker and clears ALL Logpia data from localStorage.
   */
  const disconnectGoogle = useCallback(async () => {
    if (pushTimerRef.current !== null) {
      window.clearTimeout(pushTimerRef.current)
      pushTimerRef.current = null
    }
    queuedSyncRef.current = null
    await logoutGoogleSession()
    clearAllLocalData()
    setUser(null)
    userRef.current = null
    setGuestMode(false)
    setDiary([])
    diaryRef.current = []
    setTodos([])
    todosRef.current = []
    tagsDirtyRef.current = false
    customTagsRef.current = DEFAULT_TAGS
    setCustomTags(DEFAULT_TAGS)
    setSpreadsheetUrl(null)
    spreadsheetUrlRef.current = null
    setFolderUrl(null)
    setLastSyncedAt(null)
    setSyncError(null)
    setFirstRecordTipDismissed(false)
    setJustCreatedFirstLocal(false)
    setHasLegacyTabs(false)
    loadedYearsRef.current.clear()
    availableYearsRef.current.clear()
    prevYearPrefetchedRef.current.clear()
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

  return {
    diary: visibleDiary,
    todos: visibleTodos,
    allTags,
    topTags,
    tagUsageCounts,
    addCustomTag,
    renameTag,
    reorderTags,
    deleteTag,
    user,
    authChecked,
    guestMode,
    enterGuestMode,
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
    hasLegacyTabs,
    dismissLegacyTabsNotice: () => setHasLegacyTabs(false),
    showFirstRecordTip: justCreatedFirstLocal && !user && !firstRecordTipDismissed,
    dismissFirstRecordTip,
    syncNow: (year?: number) => syncWithServer(year !== undefined ? { year } : undefined),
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
    today,
  }
}
