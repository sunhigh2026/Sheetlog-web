import { useMemo } from 'react'
import { ComposerCard } from '../components/ComposerCard'
import { DiaryCard } from '../components/DiaryCard'
import { TodoRow } from '../components/TodoRow'
import type {
  DiaryEntry,
  MoodLevel,
  TodoItem,
  TodoPriority,
} from '../types/sheetlog'
import {
  formatDisplayDate,
  getTodayDateString,
  selectTodayTodos,
} from '../utils/date'

interface HomeViewProps {
  diary: DiaryEntry[]
  todos: TodoItem[]
  availableTags: string[]
  onAddCustomTag: (tag: string) => void
  onSubmitDiary: (data: {
    date: string
    time: string
    mood: MoodLevel
    tags: string[]
    body: string
  }) => Promise<void>
  onSubmitTodo: (data: {
    createdAt: string
    priority: TodoPriority
    dueDate: string
    tags: string[]
    content: string
  }) => Promise<void>
  onToggleTodo: (id: string) => void
  onEditDiary: (entry: DiaryEntry) => void
  onDeleteDiary: (id: string) => void
  onEditTodo: (item: TodoItem) => void
  onDeleteTodo: (id: string) => void
  onOpenTodoTab: () => void
}

export function HomeView({
  diary,
  todos,
  availableTags,
  onAddCustomTag,
  onSubmitDiary,
  onSubmitTodo,
  onToggleTodo,
  onEditDiary,
  onDeleteDiary,
  onEditTodo,
  onDeleteTodo,
  onOpenTodoTab,
}: HomeViewProps) {
  const today = getTodayDateString()

  const todayTodos = useMemo(() => selectTodayTodos(todos, today), [todos, today])

  const todayDiary = useMemo(
    () => diary.filter((entry) => entry.date === today),
    [diary, today],
  )

  return (
    <div className="space-y-7">
      <h1 className="sr-only">SheetLog ホーム</h1>

      {/* Input Card */}
      <ComposerCard
        availableTags={availableTags}
        onAddCustomTag={onAddCustomTag}
        onSubmitDiary={onSubmitDiary}
        onSubmitTodo={onSubmitTodo}
      />

      {/* 1. Today's ToDo (max 5; smoothly hidden when 0 items) */}
      <div
        className={`collapse-wrapper ${todayTodos.length === 0 ? 'collapse-wrapper-closed !mt-0' : ''}`}
        aria-hidden={todayTodos.length === 0}
      >
        <div className="collapse-inner">
          <section aria-label="今日のToDo">
            <div className="mb-2.5 flex items-baseline justify-between px-1">
              <div className="flex items-baseline gap-2">
                <h2 className="text-[12.5px] font-medium tracking-[0.04em] text-[#78756E]">
                  今日のToDo
                </h2>
                <span className="text-[11.5px] tabular-nums text-[#A5A29A]">
                  {todayTodos.length}
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenTodoTab}
                className="text-[12px] text-[#8A877F] transition-colors hover:text-[#232220]"
              >
                すべて見る →
              </button>
            </div>

            <div className="paper-card divide-y divide-[#F0EEE7] px-5 py-1">
              {todayTodos.map((item) => (
                <TodoRow
                  key={item.id}
                  item={item}
                  collapseOnComplete
                  onToggleComplete={onToggleTodo}
                  onEdit={onEditTodo}
                  onDelete={onDeleteTodo}
                />
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* 2. Today's Log (Today's diary entries only) */}
      <section aria-label="今日のログ">
        <div className="mb-2.5 flex items-baseline justify-between px-1">
          <div className="flex items-baseline gap-2.5">
            <h2 className="text-[12.5px] font-medium tracking-[0.04em] text-[#78756E]">
              今日のログ
            </h2>
            <span className="text-[11.5px] text-[#A5A29A]">{formatDisplayDate(today)}</span>
          </div>
          {todayDiary.length > 0 && (
            <span className="text-[11.5px] tabular-nums text-[#A5A29A]">
              {todayDiary.length}件
            </span>
          )}
        </div>

        {todayDiary.length === 0 ? (
          <div className="rounded-[16px] border border-dashed border-[#E2DFD6] bg-white/40 px-5 py-9 text-center">
            <p className="text-[13.5px] text-[#8A877F]">今日の記録はまだありません</p>
          </div>
        ) : (
          <div className="space-y-3">
            {todayDiary.map((entry) => (
              <DiaryCard
                key={entry.id}
                entry={entry}
                onEdit={onEditDiary}
                onDelete={onDeleteDiary}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
