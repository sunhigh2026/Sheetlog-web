import { useEffect, useMemo, useRef, useState } from 'react'
import {
  PRIORITY_OPTIONS,
  getPriorityMeta,
  type TodoPriority,
} from '../types/sheetlog'
import {
  addDays,
  formatShortDate,
  formatTodoDueDate,
  getCalendarGrid,
  getTodayDateString,
  getWeekendDateString,
} from '../utils/date'

interface DueDateChipProps {
  value: string | null | undefined
  onChange: (next: string | null) => void
  align?: 'left' | 'right'
}

export function DueDateChip({ value, onChange, align = 'left' }: DueDateChipProps) {
  const [open, setOpen] = useState(false)
  const [showCalendar, setShowCalendar] = useState(false)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)

  const today = getTodayDateString()
  const tomorrow = addDays(today, 1)
  const weekend = getWeekendDateString(today)

  const initialYear = value ? Number(value.slice(0, 4)) : Number(today.slice(0, 4))
  const initialMonth = value ? Number(value.slice(5, 7)) - 1 : Number(today.slice(5, 7)) - 1
  const [viewYear, setViewYear] = useState(initialYear)
  const [viewMonth, setViewMonth] = useState(initialMonth)

  const cells = useMemo(() => getCalendarGrid(viewYear, viewMonth), [viewYear, viewMonth])

  useEffect(() => {
    if (!open) return
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (menuRef.current?.contains(target)) return
      if (triggerRef.current?.contains(target)) return
      setOpen(false)
      setShowCalendar(false)
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
        setShowCalendar(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKey, true)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKey, true)
    }
  }, [open])

  const syncCalendarMonth = () => {
    const base = value || today
    const y = Number(base.slice(0, 4))
    const m = Number(base.slice(5, 7)) - 1
    if (Number.isFinite(y) && m >= 0 && m <= 11) {
      setViewYear(y)
      setViewMonth(m)
    }
  }

  const formatted = formatTodoDueDate(value, today)

  const selectDate = (next: string | null) => {
    onChange(next)
    setOpen(false)
    setShowCalendar(false)
  }

  const shiftMonth = (delta: number) => {
    const dt = new Date(viewYear, viewMonth + delta, 1)
    setViewYear(dt.getFullYear())
    setViewMonth(dt.getMonth())
  }

  return (
    <div className="relative inline-flex shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setOpen((v) => {
            const next = !v
            if (next) syncCalendarMonth()
            return next
          })
        }}
        aria-expanded={open}
        className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12px] leading-none transition-colors focus:outline-none ${
          formatted
            ? formatted.isUrgent
              ? 'border-[#E7CEC7] bg-[#FBF1EE] font-medium text-[#B85D4B]'
              : 'border-[#D1DDD5] bg-[#F1F5F2] font-medium text-[#4F6B59]'
            : 'border-[#E6E3DA] bg-white text-[#78756E] hover:border-[#CFCBC1] hover:text-[#232220]'
        }`}
      >
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
          <path d="M8 3.5V6.5M16 3.5V6.5M3.5 10h17" />
        </svg>
        <span className="tabular-nums">{formatted ? formatted.label : '期限'}</span>
      </button>

      {open && (
        <div
          ref={menuRef}
          className={`popover-enter absolute top-full z-50 mt-2 w-[264px] max-w-[calc(100vw-2.5rem)] rounded-[14px] border border-[#E6E3DA] bg-white p-2.5 shadow-[0_10px_28px_rgba(35,34,32,0.1)] ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => selectDate(today)}
              className={`rounded-lg px-2.5 py-1.5 text-left text-[12px] transition-colors ${
                value === today
                  ? 'bg-[#EEF3F1] font-medium text-[#3F5C51]'
                  : 'bg-[#FAF9F5] text-[#232220] hover:bg-[#F1EFE9]'
              }`}
            >
              今日（{formatShortDate(today)}）
            </button>
            <button
              type="button"
              onClick={() => selectDate(tomorrow)}
              className={`rounded-lg px-2.5 py-1.5 text-left text-[12px] transition-colors ${
                value === tomorrow
                  ? 'bg-[#EEF3F1] font-medium text-[#3F5C51]'
                  : 'bg-[#FAF9F5] text-[#232220] hover:bg-[#F1EFE9]'
              }`}
            >
              明日（{formatShortDate(tomorrow)}）
            </button>
            <button
              type="button"
              onClick={() => selectDate(weekend)}
              className={`rounded-lg px-2.5 py-1.5 text-left text-[12px] transition-colors ${
                value === weekend
                  ? 'bg-[#EEF3F1] font-medium text-[#3F5C51]'
                  : 'bg-[#FAF9F5] text-[#232220] hover:bg-[#F1EFE9]'
              }`}
            >
              今週末（{formatShortDate(weekend)}）
            </button>
            <button
              type="button"
              onClick={() => {
                setShowCalendar((v) => {
                  const next = !v
                  if (next) syncCalendarMonth()
                  return next
                })
              }}
              className={`rounded-lg px-2.5 py-1.5 text-left text-[12px] transition-colors ${
                showCalendar
                  ? 'bg-[#232220] font-medium text-white'
                  : 'bg-[#FAF9F5] text-[#232220] hover:bg-[#F1EFE9]'
              }`}
            >
              日付を選ぶ
            </button>
          </div>

          {showCalendar && (
            <div className="mt-2.5 border-t border-[#F0EEE7] pt-2.5">
              <div className="mb-1.5 flex items-center justify-between px-0.5">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  aria-label="前の月"
                  className="flex h-6 w-6 items-center justify-center rounded-full text-[#78756E] hover:bg-[#F3F1EB]"
                >
                  ‹
                </button>
                <span className="text-[12px] font-medium tabular-nums text-[#232220]">
                  {viewYear}年 {viewMonth + 1}月
                </span>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  aria-label="次の月"
                  className="flex h-6 w-6 items-center justify-center rounded-full text-[#78756E] hover:bg-[#F3F1EB]"
                >
                  ›
                </button>
              </div>
              <div className="grid grid-cols-7 pb-0.5 text-center text-[10px] text-[#A5A29A]">
                {['日', '月', '火', '水', '木', '金', '土'].map((wd) => (
                  <span key={wd}>{wd}</span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-y-0.5 text-center">
                {cells.map((cell) => {
                  const isSelected = cell.date === value
                  const isToday = cell.date === today
                  return (
                    <button
                      key={cell.date}
                      type="button"
                      onClick={() => selectDate(cell.date)}
                      className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full text-[11.5px] tabular-nums transition-colors ${
                        isSelected
                          ? 'bg-[#232220] font-medium text-white'
                          : isToday
                            ? 'bg-[#EEF3F1] font-medium text-[#5B7B6F]'
                            : cell.inMonth
                              ? 'text-[#232220] hover:bg-[#F3F1EB]'
                              : 'text-[#CBC8C0]'
                      }`}
                    >
                      {cell.day}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {value && (
            <div className="mt-2 border-t border-[#F0EEE7] pt-2">
              <button
                type="button"
                onClick={() => selectDate(null)}
                className="w-full rounded-lg py-1 text-center text-[12px] text-[#8A877F] transition-colors hover:bg-[#FAF9F5] hover:text-[#232220]"
              >
                クリア
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

interface PriorityChipProps {
  value: TodoPriority | null | undefined
  onChange: (next: TodoPriority | null) => void
  align?: 'left' | 'right'
}

export function PriorityChip({ value, onChange, align = 'left' }: PriorityChipProps) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (menuRef.current?.contains(target)) return
      if (triggerRef.current?.contains(target)) return
      setOpen(false)
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKey, true)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKey, true)
    }
  }, [open])

  const meta = getPriorityMeta(value)

  const choose = (next: TodoPriority | null) => {
    onChange(next)
    setOpen(false)
  }

  return (
    <div className="relative inline-flex shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        style={
          meta
            ? {
                backgroundColor: meta.softBg,
                borderColor: meta.borderColor,
                color: meta.color,
              }
            : undefined
        }
        className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12px] leading-none transition-colors focus:outline-none ${
          meta
            ? 'font-medium'
            : 'border-[#E6E3DA] bg-white text-[#78756E] hover:border-[#CFCBC1] hover:text-[#232220]'
        }`}
      >
        {meta ? (
          <>
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: meta.color }}
              aria-hidden="true"
            />
            <span>優先度：{meta.label}</span>
          </>
        ) : (
          <span>優先度</span>
        )}
      </button>

      {open && (
        <div
          ref={menuRef}
          className={`popover-enter absolute top-full z-50 mt-2 w-[144px] rounded-[14px] border border-[#E6E3DA] bg-white p-1.5 shadow-[0_10px_28px_rgba(35,34,32,0.1)] ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {PRIORITY_OPTIONS.map((opt) => {
            const active = value === opt.value
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => choose(opt.value)}
                className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] transition-colors ${
                  active ? 'bg-[#F4F2EC] font-medium text-[#232220]' : 'text-[#5B5852] hover:bg-[#FAF9F5]'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: opt.color }}
                  aria-hidden="true"
                />
                <span>{opt.label}</span>
              </button>
            )
          })}
          <div className="my-1 border-t border-[#F0EEE7]" />
          <button
            type="button"
            onClick={() => choose(null)}
            className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12.5px] transition-colors ${
              !value ? 'bg-[#F4F2EC] font-medium text-[#232220]' : 'text-[#8A877F] hover:bg-[#FAF9F5]'
            }`}
          >
            <span className="h-2 w-2 rounded-full border border-[#D2CFC6]" aria-hidden="true" />
            <span>なし</span>
          </button>
        </div>
      )}
    </div>
  )
}
