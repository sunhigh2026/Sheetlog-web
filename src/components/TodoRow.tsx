import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { useI18n } from '../i18n/I18nContext'
import { getPriorityMeta, type TodoItem } from '../types/sheetlog'
import { formatCompletedAtShort, formatTodoDueDate } from '../utils/date'

interface TodoRowProps {
  item: TodoItem
  today?: string
  collapseOnComplete?: boolean
  onToggleComplete: (id: string) => void
  onEdit?: (item: TodoItem) => void
  onDelete?: (id: string) => void
}

const HIGH_DOT_ANGLES = [0, 52, 104, 155, 206, 258, 310]

export function TodoRow({
  item,
  today,
  collapseOnComplete = true,
  onToggleComplete,
  onEdit,
  onDelete,
}: TodoRowProps) {
  const { lang, t } = useI18n()
  const [phase, setPhase] = useState<'idle' | 'completing' | 'collapsing'>('idle')
  const [burstKey, setBurstKey] = useState(0)
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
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
        setConfirmDelete(false)
      }
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false)
        setConfirmDelete(false)
      }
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
  const dueInfo = formatTodoDueDate(item.dueDate, today, lang)
  const dueLabel = dueInfo?.label
  const repeatLabel = item.repeat ? t.repeatLabels[item.repeat] : null
  const completedFormatted = isCompleted ? formatCompletedAtShort(item.completedAt, today) : null
  const hasMetadata = Boolean(
    priorityMeta || dueInfo || repeatLabel || completedFormatted || item.tags.length > 0,
  )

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

  const contentInner = (
    <>
      <p className="text-[14.5px] leading-relaxed text-[#232220] break-words">
        <span className={`fountain-strike ${showStruck ? 'fountain-strike-active' : ''}`}>
          {item.content}
        </span>
      </p>

      {hasMetadata && (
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
              {t.priorities[priorityMeta.value]}
            </span>
          )}
          {dueInfo && dueLabel && (
            <span
              className={`tabular-nums ${
                dueInfo.isUrgent && !isCompleted
                  ? 'font-medium text-[#B85D4B]'
                  : 'text-[#8A877F]'
              }`}
            >
              {dueLabel}
            </span>
          )}
          {repeatLabel && (
            <span className="inline-flex items-center gap-0.5 text-[#8A877F]">
              <svg
                width="11"
                height="11"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M17 2l4 4-4 4" />
                <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
                <path d="M7 22l-4-4 4-4" />
                <path d="M21 13v1a4 4 0 0 1-4 4H3" />
              </svg>
              <span>{repeatLabel}</span>
            </span>
          )}
          {completedFormatted && (
            <span className="tabular-nums text-[#9A978F]">
              {t.todo.completedAtLabel(completedFormatted)}
            </span>
          )}
          {item.tags.map((tag) => (
            <span key={tag} className="text-[#9A978F]">
              #{tag}
            </span>
          ))}
        </div>
      )}
    </>
  )

  return (
    <div
      className={`collapse-wrapper ${phase === 'collapsing' ? 'collapse-wrapper-closed' : ''}`}
    >
      <div className="collapse-inner">
        <div
          className={`-mx-2 flex items-start gap-3 rounded-xl px-2 py-3 transition-colors ${
            onEdit && phase === 'idle' ? 'hover:bg-[#FAF9F5]/80' : ''
          }`}
        >
          {/* Left subtle vertical priority accent line (only when priority is set) */}
          <span
            className={`mt-0.5 w-[2.5px] shrink-0 self-stretch rounded-full ${priorityMeta && !isCompleted ? '' : 'bg-transparent'}`}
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
              lang === 'en'
                ? phase === 'completing'
                  ? 'Undo completion'
                  : isCompleted
                    ? 'Mark as open'
                    : 'Mark as done'
                : phase === 'completing'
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

          {/* Content & metadata: sibling semantic button to avoid nested interactive elements */}
          {onEdit ? (
            <button
              type="button"
              onClick={() => {
                if (phase !== 'idle') return
                onEdit(item)
              }}
              className="min-w-0 flex-1 rounded-lg text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B7B6F]/35"
            >
              {contentInner}
            </button>
          ) : (
            <div className="min-w-0 flex-1">{contentInner}</div>
          )}

          {/* Right action menu / completing undo button */}
          {phase === 'completing' ? (
            <button
              type="button"
              onClick={handleCheckboxClick}
              className="shrink-0 rounded px-1.5 py-0.5 text-[11.5px] font-medium text-[#5B7B6F] hover:bg-[#EEF3F1]"
            >
              {t.todo.undo}
            </button>
          ) : (
            (onEdit || onDelete) && (
              <div ref={menuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen((v) => !v)
                    setConfirmDelete(false)
                  }}
                  aria-label={lang === 'en' ? 'ToDo actions' : 'ToDo操作メニュー'}
                  aria-expanded={menuOpen}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-[#C5C2BA] transition-colors hover:bg-[#F4F2EC] hover:text-[#78756E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B7B6F]/35"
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
                    className="absolute right-0 top-7 z-20 min-w-[128px] rounded-xl border border-[#E6E3DA] bg-white py-1 shadow-[0_6px_18px_rgba(35,34,32,0.08)]"
                  >
                    {confirmDelete && onDelete ? (
                      <div className="px-2.5 py-1.5">
                        <p className="mb-1.5 text-[11.5px] text-[#8E5332]">
                          {lang === 'en' ? 'Delete task?' : '削除しますか？'}
                        </p>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setConfirmDelete(false)
                              setMenuOpen(false)
                            }}
                            className="flex-1 rounded-md px-2 py-1 text-[11.5px] text-[#78756E] hover:bg-[#FAF9F5]"
                          >
                            {t.common.cancel}
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setConfirmDelete(false)
                              setMenuOpen(false)
                              onDelete(item.id)
                            }}
                            className="flex-1 rounded-md bg-[#B85D4B] px-2 py-1 text-[11.5px] font-medium text-white hover:bg-[#A04E3E]"
                          >
                            {t.common.delete}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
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
                            {t.common.edit}
                          </button>
                        )}
                        {onDelete && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => setConfirmDelete(true)}
                            className="flex w-full items-center px-3 py-1.5 text-left text-[12.5px] text-[#B85D4B] hover:bg-[#FDF6F3]"
                          >
                            {t.common.delete}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  )
}
