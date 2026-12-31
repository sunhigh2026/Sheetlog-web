import { useEffect, useMemo, useRef, useState } from 'react'
import { useI18n } from '../i18n/I18nContext'
import { PRIORITY_OPTIONS, type TodoPriority, type TodoRepeat } from '../types/sheetlog'
import {
  addDays,
  DIAL_MONTH_OPTIONS,
  formatShortDate,
  formatSlashDate,
  formatTodoDueDate,
  getDaysInMonth,
  getJapaneseWeekday,
  getTodayDateString,
  getWeekendDateString,
  pad2,
  parseDateParts,
} from '../utils/date'
import { DialDrumFrame, DialWheel, type DialOption } from './DialWheel'

function localizeDueLabel(rawLabel: string, lang: 'ja' | 'en'): string {
  if (lang === 'ja') return rawLabel
  return rawLabel
    .replace('期限超過', 'Overdue')
    .replace('今日', 'Today')
    .replace('明日', 'Tomorrow')
}

interface DueDateChipProps {
  value: string | null | undefined
  onChange: (next: string | null) => void
  today?: string
  popoverDirection?: 'down' | 'up'
}

export function DueDateChip({
  value,
  onChange,
  today: todayProp,
  popoverDirection = 'down',
}: DueDateChipProps) {
  const { lang, t } = useI18n()
  const today = todayProp || getTodayDateString()
  const [dialOpen, setDialOpen] = useState(false)
  const [draftDate, setDraftDate] = useState<string>(() => value || today)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)

  const tomorrow = addDays(today, 1)
  const rawWeekend = getWeekendDateString(today)
  const weekendTarget =
    rawWeekend === today || rawWeekend === tomorrow ? addDays(rawWeekend, 7) : rawWeekend
  const weekendLabel =
    rawWeekend === today || rawWeekend === tomorrow
      ? lang === 'en'
        ? 'Next wknd'
        : '来週末'
      : lang === 'en'
        ? 'Weekend'
        : '今週末'

  const presets = [
    { label: t.common.today, date: today },
    { label: t.common.tomorrow, date: tomorrow },
    { label: weekendLabel, date: weekendTarget },
  ]

  const isPresetMatch = Boolean(value && presets.some((p) => p.date === value))
  const isCustomDate = Boolean(value && !isPresetMatch)
  const customFormatted = isCustomDate ? formatTodoDueDate(value, today) : null

  const activeDateForDial = dialOpen ? draftDate : value || today
  const { year, month, day } = parseDateParts(activeDateForDial)
  const currentYear = Number(today.slice(0, 4))

  const yearOptions = useMemo<Array<DialOption<number>>>(() => {
    const minY = Math.min(currentYear - 1, year - 1)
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
    if (!dialOpen) return
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node
      if (menuRef.current?.contains(target)) return
      if (triggerRef.current?.contains(target)) return
      setDialOpen(false)
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setDialOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKey, true)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKey, true)
    }
  }, [dialOpen])

  const updateDateParts = (nextYear: number, nextMonth: number, nextDay: number) => {
    const maxDays = getDaysInMonth(nextYear, nextMonth - 1)
    const clampedDay = Math.min(nextDay, maxDays)
    const next = `${nextYear}-${pad2(nextMonth)}-${pad2(clampedDay)}`
    setDraftDate(next)
    onChange(next)
  }

  const handleToggleDial = () => {
    if (dialOpen) {
      setDialOpen(false)
      return
    }
    setDraftDate(value || today)
    setDialOpen(true)
  }

  return (
    <div
      className="relative flex flex-wrap items-center gap-1.5"
      role="group"
      aria-label={t.composer.dueDate}
    >
      <span className="w-10 shrink-0 text-[11px] text-[#8A877F]">{t.composer.dueDate}</span>

      {presets.map((preset) => {
        const active = value === preset.date
        const isUrgent = preset.date === today
        return (
          <button
            key={preset.label}
            type="button"
            aria-pressed={active}
            onClick={() => {
              onChange(active ? null : preset.date)
              setDialOpen(false)
            }}
            title={`${preset.label} (${formatShortDate(preset.date)})`}
            className={`inline-flex h-7 items-center rounded-full border px-2.5 text-[12px] leading-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B7B6F]/35 ${
              active
                ? isUrgent
                  ? 'border-[#E7CEC7] bg-[#FBF1EE] font-medium text-[#B85D4B]'
                  : 'border-[#5B7B6F]/55 bg-[#EEF3F1] font-medium text-[#3F5C51]'
                : 'border-[#E6E3DA] bg-white text-[#78756E] hover:border-[#CFCBC1] hover:text-[#232220]'
            }`}
          >
            {preset.label}
          </button>
        )
      })}

      <div className="inline-flex items-center">
        <button
          ref={triggerRef}
          type="button"
          onClick={handleToggleDial}
          aria-expanded={dialOpen}
          aria-haspopup="dialog"
          className={`inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[12px] leading-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B7B6F]/35 ${
            isCustomDate
              ? customFormatted?.isUrgent
                ? 'border-[#E7CEC7] bg-[#FBF1EE] font-medium text-[#B85D4B]'
                : 'border-[#5B7B6F]/55 bg-[#EEF3F1] font-medium text-[#3F5C51]'
              : dialOpen
                ? 'border-[#232220] bg-[#232220] font-medium text-white'
                : 'border-[#E6E3DA] bg-white text-[#78756E] hover:border-[#CFCBC1] hover:text-[#232220]'
          }`}
        >
          <svg
            width="11.5"
            height="11.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
            <path d="M8 3.5V6.5M16 3.5V6.5M3.5 10h17" />
          </svg>
          <span className="tabular-nums">
            {isCustomDate && customFormatted
              ? localizeDueLabel(customFormatted.label, lang)
              : lang === 'en'
                ? 'Date'
                : '日付'}
          </span>
        </button>

        {isCustomDate && (
          <button
            type="button"
            onClick={() => {
              onChange(null)
              setDialOpen(false)
            }}
            aria-label={t.composer.clearDate}
            className="ml-1 flex h-5 w-5 items-center justify-center rounded-full text-[11px] text-[#A5A29A] transition-colors hover:bg-[#F3F1EB] hover:text-[#232220]"
          >
            ✕
          </button>
        )}
      </div>

      {dialOpen && (
        <div
          ref={menuRef}
          role="dialog"
          aria-label={t.composer.dueDate}
          className={`popover-enter absolute left-0 z-50 w-[248px] max-w-full rounded-[14px] border border-[#E6E3DA] bg-white p-3 shadow-[0_10px_28px_rgba(35,34,32,0.1)] ${
            popoverDirection === 'up' ? 'bottom-full mb-2' : 'top-full mt-2'
          }`}
        >
          <div className="grid grid-cols-[1.35fr_0.9fr_0.9fr] pb-1 text-center text-[10px] tracking-[0.04em] text-[#A5A29A]">
            <span>{t.dateTimePopover.year}</span>
            <span>{t.dateTimePopover.month}</span>
            <span>{t.dateTimePopover.day}</span>
          </div>

          <DialDrumFrame>
            <div className="grid grid-cols-[1.35fr_0.9fr_0.9fr] items-center">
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
            </div>
          </DialDrumFrame>

          <div className="mt-2.5 flex items-center justify-between border-t border-[#F0EEE7] pt-2">
            <button
              type="button"
              onClick={() => {
                onChange(null)
                setDialOpen(false)
              }}
              className="rounded-lg px-2 py-1 text-[11.5px] text-[#8A877F] transition-colors hover:bg-[#FAF9F5] hover:text-[#232220]"
            >
              {t.common.none}
            </button>
            <span className="text-[11.5px] tabular-nums text-[#78756E]">
              {lang === 'en'
                ? formatSlashDate(activeDateForDial)
                : `${formatSlashDate(activeDateForDial)}（${getJapaneseWeekday(activeDateForDial)}）`}
            </span>
            <button
              type="button"
              onClick={() => {
                onChange(draftDate)
                setDialOpen(false)
              }}
              className="rounded-lg bg-[#232220] px-2.5 py-1 text-[11.5px] font-medium text-white hover:bg-[#353431]"
            >
              {t.dateTimePopover.apply}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

interface PriorityChipProps {
  value: TodoPriority | null | undefined
  onChange: (next: TodoPriority | null) => void
}

export function PriorityChip({ value, onChange }: PriorityChipProps) {
  const { t } = useI18n()
  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      role="group"
      aria-label={t.composer.priority}
    >
      <span className="w-10 shrink-0 text-[11px] text-[#8A877F]">{t.composer.priority}</span>
      {PRIORITY_OPTIONS.map((opt) => {
        const active = value === opt.value
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(active ? null : opt.value)}
            style={
              active
                ? {
                    backgroundColor: opt.softBg,
                    borderColor: opt.borderColor,
                    color: opt.color,
                  }
                : undefined
            }
            className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12px] leading-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B7B6F]/35 ${
              active
                ? 'font-medium'
                : 'border-[#E6E3DA] bg-white text-[#78756E] hover:border-[#CFCBC1] hover:text-[#232220]'
            }`}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: opt.color }}
              aria-hidden="true"
            />
            <span>{t.priorities[opt.value]}</span>
          </button>
        )
      })}
    </div>
  )
}

interface RepeatChipProps {
  value: TodoRepeat | null | undefined
  onChange: (next: TodoRepeat | null) => void
}

const REPEAT_OPTIONS: Array<{ value: TodoRepeat | null; key: 'none' | 'daily' | 'weekly' | 'monthly' }> = [
  { value: null, key: 'none' },
  { value: 'daily', key: 'daily' },
  { value: 'weekly', key: 'weekly' },
  { value: 'monthly', key: 'monthly' },
]

export function RepeatChip({ value, onChange }: RepeatChipProps) {
  const { t } = useI18n()
  const normalized = value ?? null
  const [expanded, setExpanded] = useState(false)
  const isOpen = expanded || normalized !== null

  if (!isOpen) {
    return (
      <div className="flex items-center gap-1.5" role="group" aria-label={t.edit.repeatLabel}>
        <span className="w-10 shrink-0 text-[11px] text-[#8A877F]">{t.composer.repeat}</span>
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-expanded={false}
          className="inline-flex h-7 items-center gap-1 rounded-full border border-[#E6E3DA] bg-white px-2.5 text-[12px] leading-none text-[#78756E] transition-colors hover:border-[#CFCBC1] hover:text-[#232220] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D6F42]/30"
        >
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
          <span>{t.repeatLabels.none}</span>
        </button>
      </div>
    )
  }

  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      role="group"
      aria-label={t.edit.repeatLabel}
    >
      <span className="w-10 shrink-0 text-[11px] text-[#8A877F]">{t.composer.repeat}</span>
      {REPEAT_OPTIONS.map((opt) => {
        const active = normalized === opt.value
        return (
          <button
            key={opt.key}
            type="button"
            aria-pressed={active}
            onClick={() => {
              onChange(opt.value)
              if (opt.value === null) {
                setExpanded(false)
              }
            }}
            className={`inline-flex h-7 items-center rounded-full border px-2.5 text-[12px] leading-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D6F42]/30 ${
              active
                ? opt.value === null
                  ? 'border-[#D5D2C9] bg-[#F4F2EC] font-medium text-[#5B5852]'
                  : 'border-[#1D6F42]/45 bg-[#EFF6F1] font-medium text-[#1D6F42]'
                : 'border-[#E6E3DA] bg-white text-[#78756E] hover:border-[#CFCBC1] hover:text-[#232220]'
            }`}
          >
            {t.repeatLabels[opt.key]}
          </button>
        )
      })}
    </div>
  )
}
