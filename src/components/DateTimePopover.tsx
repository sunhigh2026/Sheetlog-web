import { useEffect, useMemo, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { getCalendarGrid, getTodayDateString } from '../utils/date'

export interface DateTimePopoverProps {
  open: boolean
  date: string // YYYY-MM-DD
  time: string // HH:mm
  onChangeDate: (date: string) => void
  onChangeTime: (time: string) => void
  onClose: () => void
  triggerRef?: RefObject<HTMLButtonElement | null>
}

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'] as const
const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'))

function parseYearMonth(dateStr: string): { year: number; month: number } {
  const [y, m] = dateStr.split('-').map(Number)
  if (y && m >= 1 && m <= 12) {
    return { year: y, month: m - 1 }
  }
  const now = new Date()
  return { year: now.getFullYear(), month: now.getMonth() }
}

function parseTimeParts(time: string): { hour: string; minute: string } {
  const [hRaw, mRaw] = time.split(':')
  const h = Number(hRaw)
  const m = Number(mRaw)
  return {
    hour: String(Number.isFinite(h) ? Math.max(0, Math.min(23, Math.floor(h))) : 0).padStart(2, '0'),
    minute: String(Number.isFinite(m) ? Math.max(0, Math.min(59, Math.floor(m))) : 0).padStart(2, '0'),
  }
}

function DateTimePopoverBody({
  date,
  time,
  onChangeDate,
  onChangeTime,
  onClose,
  triggerRef,
}: Omit<DateTimePopoverProps, 'open'>) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const initialYM = parseYearMonth(date)
  const [viewYear, setViewYear] = useState(initialYM.year)
  const [viewMonth, setViewMonth] = useState(initialYM.month)

  const todayStr = useMemo(() => getTodayDateString(), [])
  const cells = useMemo(() => getCalendarGrid(viewYear, viewMonth), [viewYear, viewMonth])
  const { hour, minute } = parseTimeParts(time)

  useEffect(() => {
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (containerRef.current?.contains(target)) return
      if (triggerRef?.current?.contains(target)) return
      onClose()
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    document.addEventListener('mousedown', handleMouseDown)
    document.addEventListener('keydown', handleKeyDown, true)
    return () => {
      document.removeEventListener('mousedown', handleMouseDown)
      document.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [onClose, triggerRef])

  const shiftMonth = (delta: number) => {
    const dt = new Date(viewYear, viewMonth + delta, 1)
    setViewYear(dt.getFullYear())
    setViewMonth(dt.getMonth())
  }

  const handleSelectDate = (nextDate: string, inMonth: boolean) => {
    onChangeDate(nextDate)
    if (!inMonth) {
      const ym = parseYearMonth(nextDate)
      setViewYear(ym.year)
      setViewMonth(ym.month)
    }
  }

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-label="日時を選択"
      className="popover-enter absolute left-0 top-full z-50 mt-2 w-[288px] max-w-[calc(100vw-2.5rem)] rounded-[16px] border border-[#E6E3DA] bg-[#FFFFFF] p-3.5 shadow-[0_10px_28px_rgba(35,34,32,0.09)]"
    >
      {/* Mini Calendar Header */}
      <div className="flex items-center justify-between px-0.5 pb-2">
        <button
          type="button"
          onClick={() => shiftMonth(-1)}
          aria-label="前の月"
          className="flex h-7 w-7 items-center justify-center rounded-full text-[#78756E] transition-colors hover:bg-[#F3F1EB] hover:text-[#232220] focus:outline-none"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m15 18-6-6 6-6" />
          </svg>
        </button>

        <span className="text-[13px] font-medium tabular-nums text-[#232220]">
          {viewYear}年 {viewMonth + 1}月
        </span>

        <button
          type="button"
          onClick={() => shiftMonth(1)}
          aria-label="次の月"
          className="flex h-7 w-7 items-center justify-center rounded-full text-[#78756E] transition-colors hover:bg-[#F3F1EB] hover:text-[#232220] focus:outline-none"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>
      </div>

      {/* Weekday Header */}
      <div className="grid grid-cols-7 pb-1 text-center">
        {WEEKDAYS.map((wd) => (
          <span key={wd} className="text-[10.5px] font-normal text-[#A5A29A]">
            {wd}
          </span>
        ))}
      </div>

      {/* Day Grid */}
      <div className="grid grid-cols-7 gap-y-0.5 text-center">
        {cells.map((cell) => {
          const isSelected = cell.date === date
          const isToday = cell.date === todayStr
          return (
            <button
              key={cell.date}
              type="button"
              onClick={() => handleSelectDate(cell.date, cell.inMonth)}
              aria-pressed={isSelected}
              className={`mx-auto flex h-8 w-8 items-center justify-center rounded-full text-[12.5px] tabular-nums transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B7B6F]/35 ${
                isSelected
                  ? 'bg-[#232220] font-medium text-white'
                  : isToday
                    ? 'bg-[#EEF3F1] font-medium text-[#5B7B6F] hover:bg-[#E1ECE8]'
                    : cell.inMonth
                      ? 'text-[#232220] hover:bg-[#F3F1EB]'
                      : 'text-[#CBC8C0] hover:bg-[#FAF9F5]'
              }`}
            >
              {cell.day}
            </button>
          )
        })}
      </div>

      {/* Integrated Time Section */}
      <div className="my-3 border-t border-[#F0EEE7]" />
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span className="text-[12px] text-[#8A877F]">時刻</span>

        <div className="flex items-center gap-1.5">
          <div className="relative">
            <select
              value={hour}
              onChange={(e) => onChangeTime(`${e.target.value}:${minute}`)}
              aria-label="時"
              className="h-8 appearance-none rounded-[8px] border border-[#E6E3DA] bg-[#FAF9F5] px-2.5 text-center text-[13px] tabular-nums text-[#232220] transition-colors hover:border-[#CFCBC1] focus:border-[#5B7B6F] focus:bg-white focus:outline-none"
            >
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </div>
          <span className="text-[13px] text-[#8A877F]">:</span>
          <div className="relative">
            <select
              value={minute}
              onChange={(e) => onChangeTime(`${hour}:${e.target.value}`)}
              aria-label="分"
              className="h-8 appearance-none rounded-[8px] border border-[#E6E3DA] bg-[#FAF9F5] px-2.5 text-center text-[13px] tabular-nums text-[#232220] transition-colors hover:border-[#CFCBC1] focus:border-[#5B7B6F] focus:bg-white focus:outline-none"
            >
              {MINUTES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="rounded-lg px-2 py-1 text-[12px] font-medium text-[#5B7B6F] transition-colors hover:bg-[#EEF3F1] focus:outline-none"
        >
          完了
        </button>
      </div>
    </div>
  )
}

export function DateTimePopover({
  open,
  date,
  time,
  onChangeDate,
  onChangeTime,
  onClose,
  triggerRef,
}: DateTimePopoverProps) {
  if (!open) return null
  return (
    <DateTimePopoverBody
      date={date}
      time={time}
      onChangeDate={onChangeDate}
      onChangeTime={onChangeTime}
      onClose={onClose}
      triggerRef={triggerRef}
    />
  )
}
