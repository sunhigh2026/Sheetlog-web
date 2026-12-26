import { useMemo, useState } from 'react'
import { TodoRow } from '../components/TodoRow'
import type { TodoItem } from '../types/sheetlog'
import { getTodayDateString } from '../utils/date'

interface TodoViewProps {
  todos: TodoItem[]
  onToggleTodo: (id: string) => void
  onEditTodo: (item: TodoItem) => void
  onDeleteTodo: (id: string) => void
}

export function TodoView({
  todos,
  onToggleTodo,
  onEditTodo,
  onDeleteTodo,
}: TodoViewProps) {
  const [showCompleted, setShowCompleted] = useState(true)
  const today = getTodayDateString()

  const { incomplete, completed } = useMemo(() => {
    const inc: TodoItem[] = []
    const comp: TodoItem[] = []

    for (const item of todos) {
      if (item.status === '完了') {
        comp.push(item)
      } else {
        inc.push(item)
      }
    }

    inc.sort((a, b) => {
      const aOverdue = a.dueDate !== 'なし' && a.dueDate < today ? 1 : 0
      const bOverdue = b.dueDate !== 'なし' && b.dueDate < today ? 1 : 0
      if (aOverdue !== bOverdue) return bOverdue - aOverdue

      const aMust = a.priority === 'Must' ? 1 : 0
      const bMust = b.priority === 'Must' ? 1 : 0
      if (aMust !== bMust) return bMust - aMust

      const aHasDue = a.dueDate !== 'なし' ? 1 : 0
      const bHasDue = b.dueDate !== 'なし' ? 1 : 0
      if (aHasDue !== bHasDue) return bHasDue - aHasDue
      if (aHasDue && bHasDue && a.dueDate !== b.dueDate) {
        return a.dueDate.localeCompare(b.dueDate)
      }
      return b.createdAt.localeCompare(a.createdAt)
    })

    comp.sort((a, b) => b.createdAt.localeCompare(a.createdAt))

    return { incomplete: inc, completed: comp }
  }, [todos, today])

  return (
    <div className="space-y-6">
      <div className="flex items-baseline justify-between px-1">
        <h1 className="text-[16px] font-medium tracking-[0.03em] text-[#232220]">ToDo</h1>
        <span className="text-[12px] tabular-nums text-[#A5A29A]">
          未完了 {incomplete.length}件 ・ 完了 {completed.length}件
        </span>
      </div>

      {/* Incomplete section */}
      <section aria-label="未完了のToDo">
        <h2 className="mb-2.5 px-1 text-[12px] font-medium tracking-[0.04em] text-[#78756E]">
          未完了
        </h2>

        {incomplete.length === 0 ? (
          <div className="rounded-[16px] border border-dashed border-[#E2DFD6] bg-white/40 px-5 py-9 text-center">
            <p className="text-[13.5px] text-[#8A877F]">未完了のToDoはありません</p>
          </div>
        ) : (
          <div className="paper-card divide-y divide-[#F0EEE7] px-5 py-1">
            {incomplete.map((item) => (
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
        )}
      </section>

      {/* Completed section */}
      {completed.length > 0 && (
        <section aria-label="完了済みのToDo">
          <button
            type="button"
            onClick={() => setShowCompleted((v) => !v)}
            className="mb-2.5 flex w-full items-center justify-between px-1 text-left focus:outline-none"
          >
            <span className="text-[12px] font-medium tracking-[0.04em] text-[#78756E]">
              完了済み（{completed.length}）
            </span>
            <span className="text-[11.5px] text-[#A5A29A]">
              {showCompleted ? '折りたたむ' : '表示する'}
            </span>
          </button>

          {showCompleted && (
            <div className="paper-card divide-y divide-[#F0EEE7] bg-white/80 px-5 py-1">
              {completed.map((item) => (
                <TodoRow
                  key={item.id}
                  item={item}
                  collapseOnComplete={false}
                  onToggleComplete={onToggleTodo}
                  onEdit={onEditTodo}
                  onDelete={onDeleteTodo}
                />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
