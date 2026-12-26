import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { getPriorityMeta, type TodoItem } from '../types/sheetlog'
import { formatTodoDueDate } from '../utils/date'

interface TodoRowProps {
  item: TodoItem
  collapseOnComplete?: boolean
  onToggleComplete: (id: string) => void
  onEdit?: (item: TodoItem) => void
  onDelete?: (id: string) => void
}

const HIGH_DOT_ANGLES = [0, 52, 104, 155, 206, 258, 310]

export function TodoRow({
  item,
  collapseOnComplete = true,
  onToggleComplete,
  onEdit,
  onDelete,
}: TodoRowProps) {
  const [phase, setPhase] = useState<'idle' | 'completing' | 'collapsing'>('idle')
  const [burstKey, setBurstKey] = useState(0)
  const [menuOpen, setMenuOpen] = useState(false)
  const lingerTimerRef = useRef<number | null>(null)
  const collapseTimerRef = useRef<number | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)

  const clearTimers = () => {
    if (lingerTimerRef.current !== null) {
      window.clearTimeout(lingerTimerRef.current)
      lingerTimerRef.current = null
    }
    if (collapseTimerRef.current !== null) {
      window.clearTimeout(collapseTimerRef.current)
      collapseTimerRef.current = null
    }
  }

  useEffect(() => () => clearTimers(), [])

  useEffect(() => {
    if (!menuOpen) return
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKey)
    }
  }, [menuOpen])

  const isCompleted = item.status === '完了'
  const isAnimatingComplete = phase === 'completing' || phase === 'collapsing'
  const showChecked = isCompleted || isAnimatingComplete
  const showStruck = isCompleted || isAnimatingComplete
  const priorityMeta = getPriorityMeta(item.priority)
  const dueInfo = formatTodoDueDate(item.dueDate)

  const handleCheckboxClick = (e: React.MouseEvent) => {
    e.stopPropagation()

    if (isCompleted) {
      onToggleComplete(item.id)
      return
    }

    if (phase === 'completing') {
      clearTimers()
      setPhase('idle')
      return
    }

    if (phase === 'collapsing') return

    setPhase('completing')
    if (item.priority === 'high') {
      setBurstKey((k) => k + 1)
    }

    lingerTimerRef.current = window.setTimeout(() => {
      lingerTimerRef.current = null
      if (collapseOnComplete) {
        setPhase('collapsing')
        collapseTimerRef.current = window.setTimeout(() => {
          collapseTimerRef.current = null
          onToggleComplete(item.id)
        }, 260)
      } else {
        onToggleComplete(item.id)
        setPhase('idle')
      }
    }, 520)
  }

  return (
    <div
      className={`collapse-wrapper ${phase === 'collapsing' ? 'collapse-wrapper-closed' : ''}`}
    >
      <div className="collapse-inner">
        <div
          onClick={() => onEdit?.(item)}
          role={onEdit ? 'button' : undefined}
          tabIndex={onEdit ? 0 : undefined}
          onKeyDown={(e) => {
            if (onEdit && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault()
              onEdit(item)
            }
          }}
          className={`flex items-stretch gap-3 py-3 ${
            onEdit ? 'cursor-pointer transition-colors hover:bg-[#FAF9F5]/80 -mx-2 px-2 rounded-xl' : ''
          }`}
        >
          {/* Left subtle vertical priority accent line (only when priority is set) */}
          <span
            className={`w-[2.5px] shrink-0 rounded-full ${priorityMeta && !isCompleted ? '' : 'bg-transparent'}`}
            style={
              priorityMeta && !isCompleted
                ? { backgroundColor: priorityMeta.color }
                : undefined
            }
            aria-hidden="true"
          />

          {/* Circular checkbox + subtle micro-dot burst on High priority */}
          <button
            type="button"
            onClick={handleCheckboxClick}
            aria-label={
              phase === 'completing'
                ? '完了を取り消す'
                : isCompleted
                  ? '未完了に戻す'
                  : 'タスクを完了にする'
            }
            className="relative mt-[2px] flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B7B6F]/40"
          >
            <span
              style={
                !showChecked && priorityMeta
                  ? { borderColor: priorityMeta.color }
                  : undefined
              }
              className={`flex h-[19px] w-[19px] items-center justify-center rounded-full border transition-all duration-200 ${
                showChecked
                  ? 'border-[#5B7B6F] bg-[#5B7B6F]'
                  : priorityMeta
                    ? 'bg-white'
                    : 'border-[#C8C5BC] bg-white hover:border-[#5B7B6F]'
              }`}
            >
              {showChecked && (
                <svg
                  width="10"
                  height="10"
                  viewBox="0 0 14 14"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path
                    d="M2.8 7.3 5.7 10.1 11.2 4.1"
                    className={isAnimatingComplete ? 'check-stroke-animate' : ''}
                  />
                </svg>
              )}
            </span>

            {item.priority === 'high' && burstKey > 0 && phase === 'completing' && (
              <span key={burstKey} className="pointer-events-none absolute inset-0">
                {HIGH_DOT_ANGLES.map((angle, idx) => (
                  <span
                    key={angle}
                    className="must-burst-dot"
                    style={
                      {
                        '--dot-angle': `${angle}deg`,
                        backgroundColor: idx % 2 === 0 ? '#5B7B6F' : '#B85D4B',
                      } as CSSProperties
                    }
                  />
                ))}
              </span>
            )}
          </button>

          {/* Content & metadata */}
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[14.5px] leading-relaxed text-[#232220] break-words">
                <span className={`fountain-strike ${showStruck ? 'fountain-strike-active' : ''}`}>
                  {item.content}
                </span>
              </p>

              {phase === 'completing' ? (
                <button
                  type="button"
                  onClick={handleCheckboxClick}
                  className="shrink-0 rounded px-1.5 py-0.5 text-[11.5px] font-medium text-[#5B7B6F] hover:bg-[#EEF3F1]"
                >
                  戻す
                </button>
              ) : (
                (onEdit || onDelete) && (
                  <div
                    ref={menuRef}
                    className="relative shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => setMenuOpen((v) => !v)}
                      aria-label="ToDo操作メニュー"
                      aria-expanded={menuOpen}
                      className="flex h-6 w-6 items-center justify-center rounded-md text-[#C5C2BA] transition-colors hover:bg-[#F4F2EC] hover:text-[#78756E] focus:outline-none"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <circle cx="5.5" cy="12" r="1.5" />
                        <circle cx="12" cy="12" r="1.5" />
                        <circle cx="18.5" cy="12" r="1.5" />
                      </svg>
                    </button>

                    {menuOpen && (
                      <div
                        role="menu"
                        className="absolute right-0 top-7 z-20 min-w-[116px] rounded-xl border border-[#E6E3DA] bg-white py-1 shadow-[0_6px_18px_rgba(35,34,32,0.08)]"
                      >
                        {onEdit && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuOpen(false)
                              onEdit(item)
                            }}
                            className="flex w-full items-center px-3 py-1.5 text-left text-[12.5px] text-[#232220] hover:bg-[#FAF9F5]"
                          >
                            編集する
                          </button>
                        )}
                        {onDelete && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuOpen(false)
                              onDelete(item.id)
                            }}
                            className="flex w-full items-center px-3 py-1.5 text-left text-[12.5px] text-[#B85D4B] hover:bg-[#FDF6F3]"
                          >
                            削除する
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )
              )}
            </div>

            {(priorityMeta || dueInfo || item.tags.length > 0 || item.syncStatus === 'pending') && (
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px]">
                {priorityMeta && (
                  <span
                    className="inline-flex items-center gap-1 font-medium"
                    style={{ color: isCompleted ? '#A5A29A' : priorityMeta.color }}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: isCompleted ? '#C8C5BC' : priorityMeta.color }}
                      aria-hidden="true"
                    />
                    {priorityMeta.label}
                  </span>
                )}
                {dueInfo && (
                  <span
                    className={`tabular-nums ${
                      dueInfo.isUrgent && !isCompleted
                        ? 'font-medium text-[#B85D4B]'
                        : 'text-[#8A877F]'
                    }`}
                  >
                    {dueInfo.label}
                  </span>
                )}
                {item.tags.map((tag) => (
                  <span key={tag} className="text-[#9A978F]">
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
