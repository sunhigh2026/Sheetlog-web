import { useMemo, useState } from 'react'
import { DueDateChip, PriorityChip, RepeatChip } from '../components/TodoMetaChips'
import { TodoRow } from '../components/TodoRow'
import { useI18n } from '../i18n/I18nContext'
import type { TodoItem, TodoPriority, TodoRepeat, TodoSortKey } from '../types/sheetlog'
import { getNowDateTime, sortTodoItems } from '../utils/date'

interface TodoViewProps {
  today: string
  todos: TodoItem[]
  availableTags: string[]
  onQuickAddTodo: (data: {
    createdAt: string
    priority?: TodoPriority | null
    dueDate?: string | null
    repeat?: TodoRepeat | null
    tags: string[]
    content: string
  }) => Promise<void>
  onToggleTodo: (id: string) => void
  onEditTodo: (item: TodoItem) => void
  onDeleteTodo: (id: string) => void
}

export function TodoView({
  today,
  todos,
  availableTags,
  onQuickAddTodo,
  onToggleTodo,
  onEditTodo,
  onDeleteTodo,
}: TodoViewProps) {
  const { lang, t } = useI18n()
  const [segment, setSegment] = useState<'incomplete' | 'completed'>('incomplete')
  const [sortKey, setSortKey] = useState<TodoSortKey>('due')
  const [activeTag, setActiveTag] = useState<string | null>(null)

  const sortOptions: Array<{ key: TodoSortKey; label: string }> = [
    { key: 'due', label: lang === 'en' ? 'Due date' : '期限順' },
    { key: 'priority', label: lang === 'en' ? 'Priority' : '優先度順' },
    { key: 'created', label: lang === 'en' ? 'Created' : '作成順' },
  ]

  // Quick-add state
  const [quickText, setQuickText] = useState('')
  const [quickDue, setQuickDue] = useState<string | null>(null)
  const [quickPriority, setQuickPriority] = useState<TodoPriority | null>(null)
  const [quickRepeat, setQuickRepeat] = useState<TodoRepeat | null>(null)
  const [adding, setAdding] = useState(false)

  const usedTags = useMemo(() => {
    const tagSet = new Set<string>()
    todos.forEach((item) => item.tags.forEach((tag) => tagSet.add(tag)))
    return availableTags.filter((tag) => tagSet.has(tag))
  }, [todos, availableTags])

  const { incomplete, completed } = useMemo(() => {
    const inc: TodoItem[] = []
    const comp: TodoItem[] = []

    for (const item of todos) {
      if (activeTag && !item.tags.includes(activeTag)) continue
      if (item.status === '完了') comp.push(item)
      else inc.push(item)
    }

    return {
      incomplete: sortTodoItems(inc, sortKey, today),
      completed: sortTodoItems(comp, sortKey, today),
    }
  }, [todos, activeTag, sortKey, today])

  const counts = useMemo(() => {
    let incCount = 0
    let compCount = 0
    for (const item of todos) {
      if (item.status === '完了') compCount += 1
      else incCount += 1
    }
    return { incCount, compCount }
  }, [todos])

  const COMPLETED_PAGE_SIZE = 50
  const [completedLimit, setCompletedLimit] = useState(COMPLETED_PAGE_SIZE)

  const displayedList =
    segment === 'incomplete' ? incomplete : completed.slice(0, completedLimit)
  const remainingCompleted =
    segment === 'completed' ? Math.max(0, completed.length - completedLimit) : 0

  const handleQuickAdd = async (e?: React.FormEvent) => {
    e?.preventDefault()
    const trimmed = quickText.trim()
    if (!trimmed || adding) return
    setAdding(true)
    try {
      const now = getNowDateTime()
      await onQuickAddTodo({
        createdAt: `${now.date} ${now.time}`,
        dueDate: quickDue,
        priority: quickPriority,
        repeat: quickRepeat,
        tags: activeTag ? [activeTag] : [],
        content: trimmed,
      })
      setQuickText('')
      setQuickDue(null)
      setQuickPriority(null)
      setQuickRepeat(null)
      setSegment('incomplete')
    } finally {
      setAdding(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <div className="flex items-baseline justify-between px-1">
        <h1 className="text-[16px] font-medium tracking-[0.03em] text-[#232220]">{t.todo.title}</h1>
      </div>

      {/* Quick Add Card */}
      <form onSubmit={(e) => void handleQuickAdd(e)} className="paper-card px-4 py-3">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={quickText}
            onChange={(e) => setQuickText(e.target.value)}
            maxLength={10000}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) {
                e.preventDefault()
              }
            }}
            placeholder={lang === 'en' ? 'Quick add a task…' : 'タスクをすぐ追加…'}
            aria-label={lang === 'en' ? 'Quick add a task' : 'タスクをすぐ追加'}
            className="min-w-0 flex-1 border-0 bg-transparent py-1 text-[14.5px] text-[#232220] placeholder:text-[#B0ADA5] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!quickText.trim() || adding}
            className="h-8 shrink-0 rounded-[10px] bg-[#232220] px-3.5 text-[12.5px] font-medium text-white transition-colors hover:bg-[#353431] disabled:bg-[#E9E7E0] disabled:text-[#ABA8A0]"
          >
            {lang === 'en' ? 'Add' : '追加'}
          </button>
        </div>

        <div className="mt-2.5 space-y-2 border-t border-[#F0EEE7] pt-2.5">
          <DueDateChip value={quickDue} onChange={setQuickDue} today={today} />
          <PriorityChip value={quickPriority} onChange={setQuickPriority} />
          <RepeatChip value={quickRepeat} onChange={setQuickRepeat} />
        </div>
      </form>

      {/* Top Controls: Segment switch + Sort chips */}
      <div className="space-y-3">
        <div
          role="tablist"
          aria-label={lang === 'en' ? 'ToDo view' : 'ToDo表示切替'}
          className="relative grid h-9 grid-cols-2 rounded-[10px] bg-[#ECEAE2]/75 p-[3px]"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[3px] bottom-[3px] left-[3px] w-[calc(50%-3px)] rounded-[8px] bg-white shadow-[0_1px_2px_rgba(35,34,32,0.05)] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              transform: segment === 'incomplete' ? 'translateX(0%)' : 'translateX(100%)',
            }}
          />
          <button
            type="button"
            role="tab"
            aria-selected={segment === 'incomplete'}
            onClick={() => setSegment('incomplete')}
            className={`relative z-10 text-[12.5px] tabular-nums transition-colors ${
              segment === 'incomplete'
                ? 'font-medium text-[#232220]'
                : 'text-[#8A877F] hover:text-[#232220]'
            }`}
          >
            {lang === 'en' ? `Open (${counts.incCount})` : `未完了（${counts.incCount}）`}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={segment === 'completed'}
            onClick={() => setSegment('completed')}
            className={`relative z-10 text-[12.5px] tabular-nums transition-colors ${
              segment === 'completed'
                ? 'font-medium text-[#232220]'
                : 'text-[#8A877F] hover:text-[#232220]'
            }`}
          >
            {t.todo.completedHeading(counts.compCount)}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5" role="group" aria-label={lang === 'en' ? 'Sort' : '並び替え'}>
            {sortOptions.map((opt) => {
              const active = sortKey === opt.key
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setSortKey(opt.key)}
                  className={`inline-flex h-7 items-center rounded-full border px-2.5 text-[12px] transition-colors ${
                    active
                      ? 'border-[#232220] bg-[#232220] font-medium text-white'
                      : 'border-[#E6E3DA] bg-white text-[#78756E] hover:border-[#CFCBC1]'
                  }`}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Tag filter strip (only shown when tags exist) */}
        {usedTags.length > 0 && (
          <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto py-0.5">
            <button
              type="button"
              onClick={() => setActiveTag(null)}
              className={`inline-flex h-7 shrink-0 items-center rounded-full border px-2.5 text-[12px] transition-colors ${
                activeTag === null
                  ? 'border-[#5B7B6F]/60 bg-[#EEF3F1] font-medium text-[#3F5C51]'
                  : 'border-[#E6E3DA] bg-white text-[#78756E] hover:border-[#CFCBC1]'
              }`}
            >
              {lang === 'en' ? 'All' : 'すべて'}
            </button>
            {usedTags.map((tag) => {
              const selected = activeTag === tag
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setActiveTag(selected ? null : tag)}
                  className={`inline-flex h-7 shrink-0 items-center rounded-full border px-2.5 text-[12px] transition-colors ${
                    selected
                      ? 'border-[#5B7B6F]/60 bg-[#EEF3F1] font-medium text-[#3F5C51]'
                      : 'border-[#E6E3DA] bg-white text-[#78756E] hover:border-[#CFCBC1]'
                  }`}
                >
                  #{tag}
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* List */}
      {displayedList.length === 0 ? (
        <p className="py-10 text-center text-[13.5px] text-[#9A978F]">
          {segment === 'incomplete'
            ? activeTag
              ? lang === 'en'
                ? `No open tasks for #${activeTag}`
                : `#${activeTag} の未完了タスクはありません`
              : t.todo.emptyIncomplete
            : activeTag
              ? lang === 'en'
                ? `No completed tasks for #${activeTag}`
                : `#${activeTag} の完了済みタスクはありません`
              : lang === 'en'
                ? 'No completed ToDos yet'
                : '完了済みのToDoはまだありません'}
        </p>
      ) : (
        <div className="space-y-3">
          <div className="paper-card divide-y divide-[#F0EEE7] px-5 py-1">
            {displayedList.map((item) => (
              <TodoRow
                key={item.id}
                item={item}
                today={today}
                collapseOnComplete={segment === 'incomplete'}
                onToggleComplete={onToggleTodo}
                onEdit={onEditTodo}
                onDelete={onDeleteTodo}
              />
            ))}
          </div>
          {remainingCompleted > 0 && (
            <div className="text-center">
              <button
                type="button"
                onClick={() => setCompletedLimit((n) => n + COMPLETED_PAGE_SIZE)}
                className="inline-flex h-9 items-center rounded-full border border-[#E6E3DA] bg-white px-4 text-[12.5px] font-medium text-[#555C57] transition-colors hover:border-[#CFCBC1] hover:text-[#232220]"
              >
                {t.todo.showMoreCompleted(remainingCompleted)}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
