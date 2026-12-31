import { useMemo, type ReactNode } from 'react'
import { ComposerCard } from '../components/ComposerCard'
import { DiaryCard } from '../components/DiaryCard'
import { OnThisDayCard } from '../components/OnThisDayCard'
import { TodoRow } from '../components/TodoRow'
import { useI18n } from '../i18n/I18nContext'
import type {
  DiaryEntry,
  MoodLevel,
  TodoItem,
  TodoPriority,
  TodoRepeat,
} from '../types/sheetlog'
import {
  formatDisplayDate,
  selectTodayTodos,
} from '../utils/date'

interface HomeViewProps {
  today: string
  diary: DiaryEntry[]
  todos: TodoItem[]
  availableTags: string[]
  topTags: string[]
  composerKey: number
  composerInitialDate?: string
  onResetComposerDate: () => void
  firstRecordBanner?: ReactNode
  showGuestHint?: boolean
  onAddCustomTag: (tag: string) => void
  onSubmitDiary: (data: {
    date: string
    time: string
    mood: MoodLevel | null
    tags: string[]
    body: string
  }) => Promise<void>
  onSubmitTodo: (data: {
    createdAt: string
    priority?: TodoPriority | null
    dueDate?: string | null
    repeat?: TodoRepeat | null
    tags: string[]
    content: string
  }) => Promise<void>
  onToggleTodo: (id: string) => void
  onEditDiary: (entry: DiaryEntry) => void
  onDeleteDiary: (id: string) => void
  onEditTodo: (item: TodoItem) => void
  onDeleteTodo: (id: string) => void
  onOpenTodoTab: () => void
  onOpenDiaryTab: () => void
  onOpenDiaryDate: (date: string) => void
}

export function HomeView({
  today,
  diary,
  todos,
  availableTags,
  topTags,
  composerKey,
  composerInitialDate,
  onResetComposerDate,
  firstRecordBanner,
  showGuestHint,
  onAddCustomTag,
  onSubmitDiary,
  onSubmitTodo,
  onToggleTodo,
  onEditDiary,
  onDeleteDiary,
  onEditTodo,
  onDeleteTodo,
  onOpenTodoTab,
  onOpenDiaryTab,
  onOpenDiaryDate,
}: HomeViewProps) {
  const { lang, t } = useI18n()
  const todayTodos = useMemo(() => selectTodayTodos(todos, today), [todos, today])
  const todayDiary = useMemo(
    () => diary.filter((entry) => !entry.dateUnknown && entry.date === today),
    [diary, today],
  )

  const todayDisplay = useMemo(() => {
    if (lang === 'en') {
      const [y, m, d] = today.split('-').map(Number)
      if (y && m && d) {
        return new Intl.DateTimeFormat('en-US', {
          month: 'short',
          day: 'numeric',
          weekday: 'short',
          timeZone: 'UTC',
        }).format(new Date(Date.UTC(y, m - 1, d)))
      }
    }
    return formatDisplayDate(today)
  }, [lang, today])

  return (
    <div className="grid grid-cols-1 gap-7 lg:grid-cols-[44fr_56fr] lg:items-start lg:gap-10">
      <h1 className="sr-only">{lang === 'en' ? 'Logpia Home' : 'Logpia ホーム'}</h1>

      {/* Left Page (sticky on PC >= 1024px): shared ComposerCard */}
      <div className="space-y-4 lg:sticky lg:top-24">
        <ComposerCard
          key={composerKey}
          today={today}
          availableTags={availableTags}
          topTags={topTags}
          initialDate={composerInitialDate}
          onResetDate={onResetComposerDate}
          onAddCustomTag={onAddCustomTag}
          onSubmitDiary={onSubmitDiary}
          onSubmitTodo={onSubmitTodo}
        />
        {showGuestHint && !firstRecordBanner && (
          <p className="px-1 text-center text-[11.5px] leading-relaxed text-[#78756E]">
            {t.composer.guestInlineNote}
          </p>
        )}
        {firstRecordBanner}
      </div>

      {/* Right Page: Today's ToDo (top) + Today's Log (bottom) */}
      <div className="min-w-0">
        <div
          className={`collapse-wrapper ${todayTodos.length === 0 ? 'collapse-wrapper-closed' : ''}`}
          aria-hidden={todayTodos.length === 0}
        >
          <div className="collapse-inner">
            <section aria-label={t.home.pendingTodos}>
              <div className="mb-2.5 flex items-baseline justify-between px-1">
                <div className="flex items-baseline gap-2">
                  <h2 className="text-[12.5px] font-medium tracking-[0.04em] text-[#78756E]">
                    {lang === 'en' ? 'Today’s ToDo' : '今日のToDo'}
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
                  {t.home.viewAll} →
                </button>
              </div>

              <div className="paper-card divide-y divide-[#F0EEE7] px-5 py-1">
                {todayTodos.map((item) => (
                  <TodoRow
                    key={item.id}
                    item={item}
                    today={today}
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

        <section
          aria-label={t.home.todaysLog}
          className={todayTodos.length > 0 ? 'mt-7' : ''}
        >
          {(todayDiary.length > 0 || diary.length > 0) && (
            <div className="mb-2.5 flex items-baseline justify-between px-1">
              <div className="flex items-baseline gap-2.5">
                <h2 className="text-[12.5px] font-medium tracking-[0.04em] text-[#78756E]">
                  {t.home.todaysLog}
                </h2>
                <span className="text-[11.5px] text-[#A5A29A]">
                  {todayDisplay}
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenDiaryTab}
                className="text-[12px] text-[#8A877F] transition-colors hover:text-[#232220]"
              >
                {t.home.viewAll} →
              </button>
            </div>
          )}

          {todayDiary.length === 0 ? (
            <p className="py-8 text-center text-[13.5px] text-[#9A978F]">
              {t.home.emptyTitle}
            </p>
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

        <OnThisDayCard
          today={today}
          diary={diary}
          onOpenDate={onOpenDiaryDate}
        />
      </div>
    </div>
  )
}
