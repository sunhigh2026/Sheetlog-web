import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BottomNav } from './components/BottomNav'
import { BrandMark } from './components/BrandMark'
import { ChangelogModal } from './components/ChangelogModal'
import { EditDiaryModal, EditTodoModal } from './components/EditModals'
import { Header } from './components/Header'
import { LocalModeBanner } from './components/LocalModeBanner'
import { FirstRecordBanner } from './components/PwaInstallGuide'
import { Toast, type ToastMessage } from './components/Toast'
import { WelcomeScreen } from './components/WelcomeScreen'
import { markChangelogAsRead, resolveInitialUnreadChangelog } from './data/changelog'
import { usePathname, type AppRoute } from './hooks/usePathname'
import { usePwaInstall } from './hooks/usePwaInstall'
import { useSheetLog } from './hooks/useSheetLog'
import { LandingPage } from './pages/LandingPage'
import { PrivacyPage } from './pages/PrivacyPage'
import { TermsPage } from './pages/TermsPage'
import { useI18n } from './i18n/I18nContext'
import type { DiaryEntry, TabId, TodoItem } from './types/sheetlog'
import { cleanTagName } from './utils/tags'
import { formatShortDate } from './utils/date'
import { DiaryView } from './views/DiaryView'
import { HomeView } from './views/HomeView'
import { SettingsView } from './views/SettingsView'
import { TodoView } from './views/TodoView'

function SheetLogApp({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const { lang, t } = useI18n()
  const [activeTab, setActiveTab] = useState<TabId>('home')
  const [editingDiary, setEditingDiary] = useState<DiaryEntry | null>(null)
  const [editingTodo, setEditingTodo] = useState<TodoItem | null>(null)

  const [composerKey, setComposerKey] = useState(0)
  const [composerInitialDate, setComposerInitialDate] = useState<string | undefined>(undefined)
  const [diaryInitialDate, setDiaryInitialDate] = useState<string | null>(null)
  const [hasUnreadChangelog, setHasUnreadChangelog] = useState<boolean>(() =>
    resolveInitialUnreadChangelog(),
  )
  const [changelogOpen, setChangelogOpen] = useState(false)

  const handleOpenChangelog = useCallback(() => {
    markChangelogAsRead()
    setHasUnreadChangelog(false)
    setChangelogOpen(true)
  }, [])

  const [toast, setToast] = useState<ToastMessage | null>(null)
  const toastTimerRef = useRef<number | null>(null)

  const sheetLog = useSheetLog()
  const pwa = usePwaInstall()

  const showToast = useCallback(
    (text: string, action?: { label: string; onAction: () => void }) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current)
      }
      setToast({
        id: Date.now(),
        text,
        actionLabel: action?.label,
        onAction: action?.onAction,
      })
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null)
        toastTimerRef.current = null
      }, 3000)
    },
    [],
  )

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current)
      }
    }
  }, [])

  const selectTab = useCallback((next: TabId) => {
    setActiveTab((prev) => {
      if (prev === 'home' && next !== 'home') {
        setComposerInitialDate(undefined)
      }
      return next
    })
  }, [])

  const incompleteTodoCount = useMemo(
    () => sheetLog.todos.filter((item) => item.status === '未完了').length,
    [sheetLog.todos],
  )

  const handleSyncBadgeClick = () => {
    if (sheetLog.user) {
      void sheetLog.syncNow()
    } else {
      selectTab('settings')
    }
  }

  const handleToggleTodoWithUndo = async (id: string) => {
    const result = await sheetLog.toggleTodoStatus(id)
    if (!result) return
    const toastMessage =
      result.nextStatus === '完了'
        ? result.spawnedDueDate
          ? t.todo.completedRepeatToast(formatShortDate(result.spawnedDueDate))
          : t.todo.completedToast
        : t.todo.reopenedToast
    showToast(toastMessage, {
      label: t.todo.undo,
      onAction: () => {
        void sheetLog.toggleTodoStatus(result.nextId)
      },
    })
  }

  const handleDeleteDiary = (id: string) => {
    void sheetLog.deleteDiaryEntry(id)
    showToast(t.toasts.deleted)
  }

  const handleDeleteTodo = (id: string) => {
    void sheetLog.deleteTodoItem(id)
    showToast(t.toasts.deleted)
  }

  const handleComposeForDate = (date: string) => {
    setComposerInitialDate(date)
    setComposerKey((k) => k + 1)
    setActiveTab('home')
    window.scrollTo({ top: 0, behavior: 'auto' })
  }

  const handleSubmitDiaryFromHome = async (
    data: Parameters<typeof sheetLog.addDiaryEntry>[0],
  ) => {
    await sheetLog.addDiaryEntry(data)
    setComposerInitialDate(undefined)
  }

  const handleSubmitTodoFromHome = async (
    data: Parameters<typeof sheetLog.addTodoItem>[0],
  ) => {
    await sheetLog.addTodoItem(data)
    setComposerInitialDate(undefined)
  }

  const handleDisconnectGoogle = useCallback(async () => {
    await sheetLog.disconnectGoogle()
    setActiveTab('home')
    setEditingDiary(null)
    setEditingTodo(null)
  }, [sheetLog])

  const handleConsumeDiaryInitialDate = useCallback(() => {
    setDiaryInitialDate(null)
  }, [])

  const handleRequestLoadYear = useCallback(
    (y: number) => {
      void sheetLog.loadYearIfConnected(y)
    },
    [sheetLog],
  )

  if (!sheetLog.authChecked) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#FAF9F5] text-[#5D645E]"
      >
        <BrandMark size={40} />
        <div className="flex items-center gap-2 text-[13px]">
          <span
            className="h-3.5 w-3.5 animate-spin rounded-full border-[1.8px] border-[#1D6F42] border-t-transparent"
            aria-hidden="true"
          />
          <span>{t.welcome.checking}</span>
        </div>
      </div>
    )
  }

  const hasLocalRecords = sheetLog.diary.length > 0 || sheetLog.todos.length > 0
  const shouldShowWelcome = !sheetLog.user && !sheetLog.guestMode && !hasLocalRecords

  if (shouldShowWelcome) {
    return (
      <WelcomeScreen
        authNotice={sheetLog.authNotice}
        syncError={sheetLog.syncError}
        onClearAuthNotice={sheetLog.clearAuthNotice}
        onClearSyncError={sheetLog.clearSyncError}
        onConnectGoogle={sheetLog.connectGoogle}
        onStartGuest={sheetLog.enterGuestMode}
        onNavigate={onNavigate}
      />
    )
  }

  return (
    <div className="min-h-dvh bg-[#F7F6F2] text-[#232220]">
      <Header
        syncStatus={sheetLog.headerSyncStatus}
        activeTab={activeTab}
        onSelectTab={selectTab}
        onSyncBadgeClick={handleSyncBadgeClick}
        hasUnreadChangelog={hasUnreadChangelog}
      />

      {!sheetLog.user && (
        <LocalModeBanner onConnectGoogle={sheetLog.connectGoogle} />
      )}

      <main className="mx-auto w-full max-w-[600px] px-4 pt-2 pb-24 sm:px-5 lg:max-w-[1100px] lg:px-8 lg:pt-8 lg:pb-14">
        {sheetLog.authNotice && (
          <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-[#E6E3DA] bg-white px-3.5 py-2.5 text-[12.5px] text-[#78756E]">
            <span>{sheetLog.authNotice}</span>
            <button
              type="button"
              onClick={sheetLog.clearAuthNotice}
              className="text-[#A5A29A] hover:text-[#232220]"
              aria-label={t.common.close}
            >
              ✕
            </button>
          </div>
        )}

        {sheetLog.syncError && activeTab !== 'settings' && (
          <div
            role={sheetLog.syncError.kind === 'schema_mismatch' ? 'alert' : 'status'}
            className="mb-4 rounded-xl border border-[#ECD7C9] bg-[#FDF6F0] px-3.5 py-3 text-[12.5px] text-[#8E5332]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 leading-snug">
                {sheetLog.syncError.kind === 'schema_mismatch' && (
                  <p className="font-semibold text-[#7B4526]">
                    {lang === 'en'
                      ? 'Spreadsheet columns have changed'
                      : 'スプレッドシートの列構成が変更されています'}
                  </p>
                )}
                <p>{sheetLog.syncError.message}</p>
              </div>
              <button
                type="button"
                onClick={sheetLog.clearSyncError}
                className="shrink-0 text-[#A67456] hover:text-[#7B4526]"
                aria-label={t.common.close}
              >
                ✕
              </button>
            </div>
            {(sheetLog.syncError.kind === 'auth_expired' ||
              sheetLog.syncError.kind === 'schema_mismatch') && (
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                {sheetLog.syncError.kind === 'auth_expired' && (
                  <button
                    type="button"
                    onClick={() => selectTab('settings')}
                    className="rounded-md bg-[#232220] px-2.5 py-1 text-[11.5px] font-medium text-white hover:bg-[#353431]"
                  >
                    {t.nav.settings}
                  </button>
                )}
                {sheetLog.syncError.kind === 'schema_mismatch' && (
                  <>
                    {(sheetLog.syncError.spreadsheetUrl || sheetLog.spreadsheetUrl) && (
                      <a
                        href={sheetLog.syncError.spreadsheetUrl || sheetLog.spreadsheetUrl || '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md bg-[#232220] px-3 py-1 text-[11.5px] font-medium text-white hover:bg-[#353431]"
                      >
                        {lang === 'en' ? 'Open Spreadsheet ↗' : 'スプレッドシートを開く ↗'}
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => void sheetLog.syncNow(sheetLog.syncError?.year)}
                      className="rounded-md border border-[#D8C2B3] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#7B4526] hover:bg-[#FAF5F1]"
                    >
                      {lang === 'en' ? 'Re-check & sync' : '再確認して同期'}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {sheetLog.hasLegacyTabs && sheetLog.user && (
          <div
            role="status"
            className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6E3DA] bg-white px-3.5 py-2.5 text-[12px] text-[#78756E]"
          >
            <span className="leading-snug">
              {lang === 'en'
                ? 'Legacy tabs remain in your spreadsheet (original data is kept as a backup).'
                : '旧形式のタブがスプレッドシート内に残っています（元データはバックアップとして保持されています）。'}
            </span>
            <div className="flex shrink-0 items-center gap-2">
              {sheetLog.spreadsheetUrl && (
                <a
                  href={sheetLog.spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-[#5B7B6F] hover:underline"
                >
                  {lang === 'en' ? 'Open ↗' : '開く ↗'}
                </a>
              )}
              <button
                type="button"
                onClick={sheetLog.dismissLegacyTabsNotice}
                className="text-[#A5A29A] hover:text-[#232220]"
                aria-label={t.common.close}
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {activeTab === 'home' && (
          <HomeView
            today={sheetLog.today}
            diary={sheetLog.diary}
            todos={sheetLog.todos}
            availableTags={sheetLog.allTags}
            topTags={sheetLog.topTags}
            composerKey={composerKey}
            composerInitialDate={composerInitialDate}
            onResetComposerDate={() => setComposerInitialDate(undefined)}
            firstRecordBanner={
              sheetLog.showFirstRecordTip ? (
                <FirstRecordBanner
                  pwa={pwa}
                  onConnectGoogle={sheetLog.connectGoogle}
                  onDismiss={sheetLog.dismissFirstRecordTip}
                />
              ) : null
            }
            showGuestHint={!sheetLog.user}
            onAddCustomTag={sheetLog.addCustomTag}
            onSubmitDiary={handleSubmitDiaryFromHome}
            onSubmitTodo={handleSubmitTodoFromHome}
            onToggleTodo={(id) => void handleToggleTodoWithUndo(id)}
            onEditDiary={setEditingDiary}
            onDeleteDiary={handleDeleteDiary}
            onEditTodo={setEditingTodo}
            onDeleteTodo={handleDeleteTodo}
            onOpenTodoTab={() => selectTab('todo')}
            onOpenDiaryTab={() => selectTab('diary')}
            onOpenDiaryDate={(date) => {
              setDiaryInitialDate(date)
              selectTab('diary')
              window.scrollTo({ top: 0, behavior: 'auto' })
            }}
          />
        )}

        {activeTab === 'diary' && (
          <DiaryView
            today={sheetLog.today}
            diary={sheetLog.diary}
            availableTags={sheetLog.allTags}
            initialDate={diaryInitialDate}
            onConsumeInitialDate={handleConsumeDiaryInitialDate}
            onEditDiary={setEditingDiary}
            onDeleteDiary={handleDeleteDiary}
            onComposeForDate={handleComposeForDate}
            onRequestLoadYear={handleRequestLoadYear}
            onNotify={(text) => showToast(text)}
          />
        )}

        {activeTab === 'todo' && (
          <TodoView
            today={sheetLog.today}
            todos={sheetLog.todos}
            availableTags={sheetLog.allTags}
            onQuickAddTodo={sheetLog.addTodoItem}
            onToggleTodo={(id) => void handleToggleTodoWithUndo(id)}
            onEditTodo={setEditingTodo}
            onDeleteTodo={handleDeleteTodo}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            user={sheetLog.user}
            spreadsheetUrl={sheetLog.spreadsheetUrl}
            folderUrl={sheetLog.folderUrl}
            lastSyncedAt={sheetLog.lastSyncedAt}
            isSyncing={sheetLog.isSyncing}
            pendingCount={sheetLog.pendingCount}
            syncError={sheetLog.syncError}
            diaryCount={sheetLog.diary.length}
            todoCount={sheetLog.todos.length}
            allTags={sheetLog.allTags}
            topTags={sheetLog.topTags}
            tagUsageCounts={sheetLog.tagUsageCounts}
            pwa={pwa}
            onAddTag={sheetLog.addCustomTag}
            onRenameTag={(oldTag, newTag) => {
              const cleaned = cleanTagName(newTag)
              const merged = Boolean(
                cleaned && cleaned !== oldTag && sheetLog.allTags.includes(cleaned),
              )
              const ok = sheetLog.renameTag(oldTag, newTag)
              if (ok) {
                showToast(
                  lang === 'en'
                    ? merged
                      ? `Merged #${oldTag} into #${cleaned}`
                      : `Renamed #${oldTag} to #${cleaned}`
                    : merged
                      ? `#${oldTag} を #${cleaned} に統合しました`
                      : `#${oldTag} → #${cleaned} に変更しました`,
                )
              }
              return ok
            }}
            onReorderTags={sheetLog.reorderTags}
            onDeleteTag={(tag) => {
              sheetLog.deleteTag(tag)
              showToast(lang === 'en' ? `Deleted #${tag}` : `#${tag} を削除しました`)
            }}
            onConnectGoogle={sheetLog.connectGoogle}
            onDisconnectGoogle={handleDisconnectGoogle}
            onSyncNow={sheetLog.syncNow}
            onClearError={sheetLog.clearSyncError}
            onNavigate={onNavigate}
            hasUnreadChangelog={hasUnreadChangelog}
            onOpenChangelog={handleOpenChangelog}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={selectTab}
        incompleteTodoCount={incompleteTodoCount}
        hasUnreadChangelog={hasUnreadChangelog}
      />

      {editingDiary && (
        <EditDiaryModal
          entry={editingDiary}
          today={sheetLog.today}
          availableTags={sheetLog.allTags}
          onSave={(patch) => sheetLog.updateDiaryEntry(editingDiary.id, patch)}
          onDelete={handleDeleteDiary}
          onConvertToTodo={async (entry) => {
            await sheetLog.convertDiaryToTodo(entry)
            showToast(t.diary.convertedToTodo)
          }}
          onClose={() => setEditingDiary(null)}
        />
      )}

      {editingTodo && (
        <EditTodoModal
          item={editingTodo}
          today={sheetLog.today}
          availableTags={sheetLog.allTags}
          onSave={(patch) => sheetLog.updateTodoItem(editingTodo.id, patch)}
          onDelete={handleDeleteTodo}
          onConvertToDiary={async (item) => {
            await sheetLog.convertTodoToDiary(item)
            showToast(t.todo.convertedToDiary)
          }}
          onClose={() => setEditingTodo(null)}
        />
      )}

      <ChangelogModal open={changelogOpen} onClose={() => setChangelogOpen(false)} />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  )
}

export function App() {
  const { route, navigate } = usePathname()

  if (route === '/') {
    return <LandingPage onNavigate={navigate} />
  }
  if (route === '/privacy') {
    return <PrivacyPage onNavigate={navigate} />
  }
  if (route === '/terms') {
    return <TermsPage onNavigate={navigate} />
  }
  return <SheetLogApp onNavigate={navigate} />
}

export default App
