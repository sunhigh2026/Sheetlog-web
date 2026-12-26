import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { TodoItem } from '../types/sheetlog'
import { formatDueDateLabel } from '../utils/date'

interface TodoRowProps {
  item: TodoItem
  collapseOnComplete?: boolean
  onToggleComplete: (id: string) => void
  onEdit?: (item: TodoItem) => void
  onDelete?: (id: string) => void
}

const MUST_DOT_ANGLES = [0, 52, 104, 155, 206, 258, 310]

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

  useEffect(() => {
    return () => clearTimers()
  }, [])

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

  const handleCheckboxClick = () => {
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
    if (item.priority === 'Must') {
      setBurstKey((k) => k + 1)
    }

    lingerTimerRef.current = window.setTimeout(() => {
      lingerTimerRef.current = null
      if (collapseOnComplete) {
        setPhase('collapsing')
        collapseTimerRef.current = window.setTimeout(() => {
          collapseTimerRef.current = null
          onToggleComplete(item.id)
        }, 280)
      } else {
        onToggleComplete(item.id)
        setPhase('idle')
      }
    }, 600)
  }

  const dueInfo = formatDueDateLabel(item.dueDate)
  const showDue = item.dueDate && item.dueDate !== 'なし'

  return (
    <div
      className={`collapse-wrapper ${phase === 'collapsing' ? 'collapse-wrapper-closed' : ''}`}
    >
      <div className="collapse-inner">
        <div className="flex items-start gap-3 py-3">
          {/* Circular checkbox + Must micro-dots */}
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
            className="relative mt-[3px] flex h-[19px] w-[19px] shrink-0 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B7B6F]/40"
          >
            <span
              className={`flex h-[19px] w-[19px] items-center justify-center rounded-full border transition-all duration-200 ${
                showChecked
                  ? 'border-[#5B7B6F] bg-[#5B7B6F]'
                  : item.priority === 'Must'
                    ? 'border-[#B86A50] bg-white hover:bg-[#FDF6F3]'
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

            {item.priority === 'Must' && burstKey > 0 && phase === 'completing' && (
              <span key={burstKey} className="pointer-events-none absolute inset-0">
                {MUST_DOT_ANGLES.map((angle, idx) => (
                  <span
                    key={angle}
                    className="must-burst-dot"
                    style={
                      {
                        '--dot-angle': `${angle}deg`,
                        backgroundColor: idx % 2 === 0 ? '#5B7B6F' : '#C98A68',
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
                <span
                  className={`fountain-strike ${showStruck ? 'fountain-strike-active' : ''}`}
                >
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
                  <div ref={menuRef} className="relative shrink-0">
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
                        className="absolute right-0 top-7 z-20 min-w-[112px] rounded-xl border border-[#E6E3DA] bg-white py-1 shadow-[0_6px_18px_rgba(35,34,32,0.08)]"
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
                            className="flex w-full items-center px-3 py-1.5 text-left text-[12.5px] text-[#B26045] hover:bg-[#FDF6F3]"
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

            {(item.priority === 'Must' ||
              showDue ||
              item.tags.length > 0 ||
              (item.syncState !== 'synced' && item.syncState !== 'local')) && (
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px]">
                {item.priority === 'Must' && (
                  <span className="font-medium text-[#B26045]">Must</span>
                )}
                {showDue && (
                  <span
                    className={
                      dueInfo.isOverdue && !isCompleted
                        ? 'font-medium text-[#B26045]'
                        : dueInfo.isToday && !isCompleted
                          ? 'text-[#5B7B6F]'
                          : 'text-[#9A978F]'
                    }
                  >
                    {dueInfo.label}
                  </span>
                )}
                {item.tags.map((tag) => (
                  <span key={tag} className="text-[#9A978F]">
                    #{tag}
                  </span>
                ))}
                {item.syncState !== 'synced' && item.syncState !== 'local' && (
                  <span className="text-[#B8734A]">未同期</span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
