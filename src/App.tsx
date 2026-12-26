import { useMemo, useState } from 'react'
import { BottomNav } from './components/BottomNav'
import { EditDiaryModal, EditTodoModal } from './components/EditModals'
import { Header } from './components/Header'
import { MergeModal } from './components/MergeModal'
import { useSheetLog } from './hooks/useSheetLog'
import type { DiaryEntry, TabId, TodoItem } from './types/sheetlog'
import { DiaryView } from './views/DiaryView'
import { HomeView } from './views/HomeView'
import { SettingsView } from './views/SettingsView'
import { TodoView } from './views/TodoView'

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>('home')
  const [editingDiary, setEditingDiary] = useState<DiaryEntry | null>(null)
  const [editingTodo, setEditingTodo] = useState<TodoItem | null>(null)

  const sheetLog = useSheetLog()

  const incompleteTodoCount = useMemo(
    () => sheetLog.todos.filter((t) => t.status === '未完了').length,
    [sheetLog.todos],
  )

  const handleSyncBadgeClick = () => {
    if (sheetLog.user) {
      void sheetLog.syncNow()
    } else {
      setActiveTab('settings')
    }
  }

  const handleDeleteDiary = (id: string) => {
    if (window.confirm('この日記を削除しますか？')) {
      void sheetLog.deleteDiaryEntry(id)
    }
  }

  const handleDeleteTodo = (id: string) => {
    if (window.confirm('このToDoを削除しますか？')) {
      void sheetLog.deleteTodoItem(id)
    }
  }

  return (
    <div className="min-h-dvh bg-[#F7F6F2] text-[#232220]">
      <Header
        syncStatus={sheetLog.headerSyncStatus}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onSyncBadgeClick={handleSyncBadgeClick}
      />

      <main className="mx-auto w-full max-w-[600px] px-4 pt-2 pb-24 sm:px-5 lg:max-w-[1100px] lg:px-8 lg:pt-8 lg:pb-14">
        {/* Quiet notice or error banner (outside settings tab so user stays calmly informed) */}
        {sheetLog.authNotice && (
          <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-[#E6E4DD] bg-white px-3.5 py-2.5 text-[12.5px] text-[#78756E]">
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
                  onClick={() => setActiveTab('settings')}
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
            diary={sheetLog.diary}
            todos={sheetLog.todos}
            availableTags={sheetLog.allTags}
            onAddCustomTag={sheetLog.addCustomTag}
            onSubmitDiary={sheetLog.addDiaryEntry}
            onSubmitTodo={sheetLog.addTodoItem}
            onToggleTodo={(id) => void sheetLog.toggleTodoStatus(id)}
            onEditDiary={setEditingDiary}
            onDeleteDiary={handleDeleteDiary}
            onEditTodo={setEditingTodo}
            onDeleteTodo={handleDeleteTodo}
            onOpenTodoTab={() => setActiveTab('todo')}
            onOpenDiaryTab={() => setActiveTab('diary')}
          />
        )}

        {activeTab === 'diary' && (
          <DiaryView
            diary={sheetLog.diary}
            availableTags={sheetLog.allTags}
            onEditDiary={setEditingDiary}
            onDeleteDiary={handleDeleteDiary}
          />
        )}

        {activeTab === 'todo' && (
          <TodoView
            todos={sheetLog.todos}
            onToggleTodo={(id) => void sheetLog.toggleTodoStatus(id)}
            onEditTodo={setEditingTodo}
            onDeleteTodo={handleDeleteTodo}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            user={sheetLog.user}
            driveIds={sheetLog.driveIds}
            lastSyncedAt={sheetLog.lastSyncedAt}
            isSyncing={sheetLog.isSyncing}
            syncError={sheetLog.syncError}
            diaryCount={sheetLog.diary.length}
            todoCount={sheetLog.todos.length}
            onConnectGoogle={sheetLog.connectGoogle}
            onDisconnectGoogle={sheetLog.disconnectGoogle}
            onSyncNow={sheetLog.syncNow}
            onClearError={sheetLog.clearSyncError}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        incompleteTodoCount={incompleteTodoCount}
      />

      {/* First Google login merge prompt */}
      {sheetLog.pendingMerge && (
        <MergeModal
          pending={sheetLog.pendingMerge}
          onResolve={(strategy) => void sheetLog.resolveLocalMerge(strategy)}
        />
      )}

      {/* Edit modals */}
      {editingDiary && (
        <EditDiaryModal
          entry={editingDiary}
          availableTags={sheetLog.allTags}
          onSave={(patch) => sheetLog.updateDiaryEntry(editingDiary.id, patch)}
          onClose={() => setEditingDiary(null)}
        />
      )}

      {editingTodo && (
        <EditTodoModal
          item={editingTodo}
          availableTags={sheetLog.allTags}
          onSave={(patch) => sheetLog.updateTodoItem(editingTodo.id, patch)}
          onClose={() => setEditingTodo(null)}
        />
      )}
    </div>
  )
}

export default App
