import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BottomNav } from './components/BottomNav'
import { EditDiaryModal, EditTodoModal } from './components/EditModals'
import { Header } from './components/Header'
import { FirstRecordBanner } from './components/PwaInstallGuide'
import { Toast, type ToastMessage } from './components/Toast'
import { usePathname, type AppRoute } from './hooks/usePathname'
import { usePwaInstall } from './hooks/usePwaInstall'
import { useSheetLog } from './hooks/useSheetLog'
import { LandingPage } from './pages/LandingPage'
import { PrivacyPage } from './pages/PrivacyPage'
import { TermsPage } from './pages/TermsPage'
import type { DiaryEntry, TabId, TodoItem } from './types/sheetlog'
import { DiaryView } from './views/DiaryView'
import { HomeView } from './views/HomeView'
import { SettingsView } from './views/SettingsView'
import { TodoView } from './views/TodoView'

function SheetLogApp({ onNavigate }: { onNavigate: (route: AppRoute) => void }) {
  const [activeTab, setActiveTab] = useState<TabId>('home')
  const [editingDiary, setEditingDiary] = useState<DiaryEntry | null>(null)
  const [editingTodo, setEditingTodo] = useState<TodoItem | null>(null)

  const [composerKey, setComposerKey] = useState(0)
  const [composerInitialDate, setComposerInitialDate] = useState<string | undefined>(undefined)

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
    () => sheetLog.todos.filter((t) => t.status === '未完了').length,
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
    showToast(result.nextStatus === '完了' ? '完了にしました' : '未完了に戻しました', {
      label: '元に戻す',
      onAction: () => {
        void sheetLog.updateTodoItem(id, { status: result.previousStatus })
      },
    })
  }

  const handleDeleteDiary = (id: string) => {
    void sheetLog.deleteDiaryEntry(id)
    showToast('日記を削除しました')
  }

  const handleDeleteTodo = (id: string) => {
    void sheetLog.deleteTodoItem(id)
    showToast('ToDoを削除しました')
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

  return (
    <div className="min-h-dvh bg-[#F7F6F2] text-[#232220]">
      <Header
        syncStatus={sheetLog.headerSyncStatus}
        activeTab={activeTab}
        onSelectTab={selectTab}
        onSyncBadgeClick={handleSyncBadgeClick}
      />

      <main className="mx-auto w-full max-w-[600px] px-4 pt-2 pb-24 sm:px-5 lg:max-w-[1100px] lg:px-8 lg:pt-8 lg:pb-14">
        {sheetLog.authNotice && (
          <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-[#E6E3DA] bg-white px-3.5 py-2.5 text-[12.5px] text-[#78756E]">
            <span>{sheetLog.authNotice}</span>
            <button
              type="button"
              onClick={sheetLog.clearAuthNotice}
              className="text-[#A5A29A] hover:text-[#232220]"
              aria-label="閉じる"
            >
              ✕
            </button>
          </div>
        )}

        {sheetLog.syncError && activeTab !== 'settings' && (
          <div
            role="status"
            className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-[#ECD7C9] bg-[#FDF6F0] px-3.5 py-2.5 text-[12.5px] text-[#8E5332]"
          >
            <span className="leading-snug">{sheetLog.syncError.message}</span>
            <div className="flex shrink-0 items-center gap-2">
              {sheetLog.syncError.kind === 'auth_expired' && (
                <button
                  type="button"
                  onClick={() => selectTab('settings')}
                  className="rounded-md bg-[#232220] px-2.5 py-1 text-[11px] font-medium text-white"
                >
                  設定へ
                </button>
              )}
              <button
                type="button"
                onClick={sheetLog.clearSyncError}
                className="text-[#A67456] hover:text-[#7B4526]"
                aria-label="閉じる"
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
          />
        )}

        {activeTab === 'diary' && (
          <DiaryView
            today={sheetLog.today}
            diary={sheetLog.diary}
            availableTags={sheetLog.allTags}
            onEditDiary={setEditingDiary}
            onDeleteDiary={handleDeleteDiary}
            onComposeForDate={handleComposeForDate}
            onRequestLoadYear={(y) => void sheetLog.loadYearIfConnected(y)}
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
            pwa={pwa}
            onConnectGoogle={sheetLog.connectGoogle}
            onDisconnectGoogle={sheetLog.disconnectGoogle}
            onSyncNow={sheetLog.syncNow}
            onClearError={sheetLog.clearSyncError}
            onNavigate={onNavigate}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={selectTab}
        incompleteTodoCount={incompleteTodoCount}
      />

      {editingDiary && (
        <EditDiaryModal
          entry={editingDiary}
          availableTags={sheetLog.allTags}
          onSave={(patch) => sheetLog.updateDiaryEntry(editingDiary.id, patch)}
          onDelete={handleDeleteDiary}
          onConvertToTodo={async (entry) => {
            await sheetLog.convertDiaryToTodo(entry)
            showToast('ToDoへ変換しました')
          }}
          onClose={() => setEditingDiary(null)}
        />
      )}

      {editingTodo && (
        <EditTodoModal
          item={editingTodo}
          availableTags={sheetLog.allTags}
          onSave={(patch) => sheetLog.updateTodoItem(editingTodo.id, patch)}
          onDelete={handleDeleteTodo}
          onConvertToDiary={async (item) => {
            await sheetLog.convertTodoToDiary(item)
            showToast('日記へ変換しました')
          }}
          onClose={() => setEditingTodo(null)}
        />
      )}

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
