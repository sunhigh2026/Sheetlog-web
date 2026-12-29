import { useEffect, useMemo, useRef } from 'react'
import type { RefObject } from 'react'
import { useI18n } from '../i18n/I18nContext'
import {
  addDays,
  DIAL_MONTH_OPTIONS,
  formatSlashDate,
  getDaysInMonth,
  getJapaneseWeekday,
  getNowDateTime,
  getTodayDateString,
  pad2,
  parseDateParts,
} from '../utils/date'
import { DialDrumFrame, DialWheel, type DialOption } from './DialWheel'

export interface DateTimePopoverProps {
  open: boolean
  date: string // YYYY-MM-DD
  time: string // HH:mm
  today?: string
  onChangeDate: (date: string) => void
  onChangeTime: (time: string) => void
  onConfirm?: (date: string, time: string) => void
  onClose: () => void
  triggerRef?: RefObject<HTMLButtonElement | null>
}

const HOUR_OPTIONS: Array<DialOption<string>> = Array.from({ length: 24 }, (_, i) => {
  const s = pad2(i)
  return { value: s, label: s }
})

const MINUTE_OPTIONS: Array<DialOption<string>> = Array.from({ length: 60 }, (_, i) => {
  const s = pad2(i)
  return { value: s, label: s }
})

function parseTimeParts(time: string): { hour: string; minute: string } {
  const [hRaw, mRaw] = time.split(':')
  const h = Number(hRaw)
  const m = Number(mRaw)
  return {
    hour: pad2(Number.isFinite(h) ? Math.max(0, Math.min(23, Math.floor(h))) : 0),
    minute: pad2(Number.isFinite(m) ? Math.max(0, Math.min(59, Math.floor(m))) : 0),
  }
}

function formatPopoverWeekday(dateStr: string, lang: 'ja' | 'en'): string {
  if (lang === 'ja') return `（${getJapaneseWeekday(dateStr)}）`
  const { year, month, day } = parseDateParts(dateStr)
  const dt = new Date(year, month - 1, day)
  if (Number.isNaN(dt.getTime())) return ''
  return ` (${new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(dt)})`
}

function DateTimePopoverBody({
  date,
  time,
  today: todayProp,
  onChangeDate,
  onChangeTime,
  onConfirm,
  onClose,
  triggerRef,
}: Omit<DateTimePopoverProps, 'open'>) {
  const { lang, t } = useI18n()
  const containerRef = useRef<HTMLDivElement | null>(null)
  const { year, month, day } = parseDateParts(date)
  const { hour, minute } = parseTimeParts(time)

  const today = todayProp || getTodayDateString()
  const yesterday = addDays(today, -1)
  const twoDaysAgo = addDays(today, -2)
  const currentYear = Number(today.slice(0, 4))

  const yearOptions = useMemo<Array<DialOption<number>>>(() => {
    const minY = Math.min(currentYear - 5, year - 1)
    const maxY = Math.max(currentYear + 5, year + 1)
    const list: Array<DialOption<number>> = []
    for (let y = minY; y <= maxY; y += 1) {
      list.push({ value: y, label: String(y) })
    }
    return list
  }, [currentYear, year])

  const dayOptions = useMemo<Array<DialOption<number>>>(() => {
    const maxDays = getDaysInMonth(year, month - 1)
    return Array.from({ length: maxDays }, (_, i) => ({
      value: i + 1,
      label: `${i + 1}`,
    }))
  }, [year, month])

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

  const updateDateParts = (nextYear: number, nextMonth: number, nextDay: number) => {
    const maxDays = getDaysInMonth(nextYear, nextMonth - 1)
    const clampedDay = Math.min(nextDay, maxDays)
    onChangeDate(`${nextYear}-${pad2(nextMonth)}-${pad2(clampedDay)}`)
  }

  const jumpToNow = () => {
    const now = getNowDateTime()
    onChangeDate(now.date)
    onChangeTime(now.time)
  }

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-label={t.dateTimePopover.title}
      className="popover-enter absolute left-0 top-full z-50 mt-2 w-[320px] max-w-[calc(100vw-2rem)] rounded-[16px] border border-[#E6E3DA] bg-[#FFFFFF] p-3.5 shadow-[0_10px_28px_rgba(35,34,32,0.1)]"
    >
      {/* 1-tap quick date/time shortcuts */}
      <div className="flex items-center justify-between gap-1 pb-2.5">
        <div className="flex items-center gap-1">
          {[
            { label: t.common.today, target: today },
            { label: lang === 'en' ? 'Yesterday' : '昨日', target: yesterday },
            { label: lang === 'en' ? '2d ago' : '一昨日', target: twoDaysAgo },
          ].map((preset) => {
            const active = date === preset.target
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => onChangeDate(preset.target)}
                className={`h-6 rounded-full px-2.5 text-[11.5px] transition-colors focus:outline-none ${
                  active
                    ? 'bg-[#EEF3F1] font-medium text-[#3F5C51]'
                    : 'bg-[#F5F3EE] text-[#78756E] hover:bg-[#EBE8DF] hover:text-[#232220]'
                }`}
              >
                {preset.label}
              </button>
            )
          })}
        </div>
        <button
          type="button"
          onClick={jumpToNow}
          className="h-6 rounded-full border border-[#E6E3DA] bg-white px-2.5 text-[11.5px] text-[#5B7B6F] transition-colors hover:border-[#5B7B6F]/45 hover:bg-[#F1F5F2] focus:outline-none"
        >
          {t.common.now}
        </button>
      </div>

      {/* Column headers */}
      <div className="grid grid-cols-[1.35fr_0.85fr_0.85fr_10px_0.9fr_8px_0.9fr] items-center pb-1 text-center text-[10px] tracking-[0.04em] text-[#A5A29A]">
        <span>{t.dateTimePopover.year}</span>
        <span>{t.dateTimePopover.month}</span>
        <span>{t.dateTimePopover.day}</span>
        <span aria-hidden="true" />
        <span>{t.dateTimePopover.hour}</span>
        <span aria-hidden="true" />
        <span>{t.dateTimePopover.minute}</span>
      </div>

      {/* Single-screen 5-dial drum picker */}
      <DialDrumFrame>
        <div className="grid grid-cols-[1.35fr_0.85fr_0.85fr_10px_0.9fr_8px_0.9fr] items-center">
          <DialWheel
            ariaLabel={t.dateTimePopover.year}
            options={yearOptions}
            value={year}
            onChange={(nextYear) => updateDateParts(nextYear, month, day)}
          />
          <DialWheel
            ariaLabel={t.dateTimePopover.month}
            options={DIAL_MONTH_OPTIONS}
            value={month}
            onChange={(nextMonth) => updateDateParts(year, nextMonth, day)}
          />
          <DialWheel
            ariaLabel={t.dateTimePopover.day}
            options={dayOptions}
            value={Math.min(day, dayOptions.length)}
            onChange={(nextDay) => updateDateParts(year, month, nextDay)}
          />

          <span className="text-center text-[#D8D4CA]" aria-hidden="true">
            |
          </span>

          <DialWheel
            ariaLabel={t.dateTimePopover.hour}
            options={HOUR_OPTIONS}
            value={hour}
            onChange={(nextHour) => onChangeTime(`${nextHour}:${minute}`)}
          />
          <span className="text-center text-[13px] font-medium text-[#78756E]" aria-hidden="true">
            :
          </span>
          <DialWheel
            ariaLabel={t.dateTimePopover.minute}
            options={MINUTE_OPTIONS}
            value={minute}
            onChange={(nextMinute) => onChangeTime(`${hour}:${nextMinute}`)}
          />
        </div>
      </DialDrumFrame>

      {/* Footer summary + done */}
      <div className="mt-2.5 flex items-center justify-between border-t border-[#F0EEE7] pt-2.5">
        <span className="text-[12px] tabular-nums text-[#78756E]">
          {formatSlashDate(date)}
          {formatPopoverWeekday(date, lang)} {hour}:{minute}
        </span>
        <button
          type="button"
          onClick={() => {
            onConfirm?.(date, time)
            onClose()
          }}
          className="rounded-lg bg-[#232220] px-3 py-1 text-[12px] font-medium text-white transition-colors hover:bg-[#353431] focus:outline-none"
        >
          {t.dateTimePopover.apply}
        </button>
      </div>
    </div>
  )
}

export function DateTimePopover({
  open,
  date,
  time,
  today,
  onChangeDate,
  onChangeTime,
  onConfirm,
  onClose,
  triggerRef,
}: DateTimePopoverProps) {
  if (!open) return null
  return (
    <DateTimePopoverBody
      date={date}
      time={time}
      today={today}
      onChangeDate={onChangeDate}
      onChangeTime={onChangeTime}
      onConfirm={onConfirm}
      onClose={onClose}
      triggerRef={triggerRef}
    />
  )
}
