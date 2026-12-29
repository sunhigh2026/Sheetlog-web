import { useMemo, useState } from 'react'
import { useI18n } from '../i18n/I18nContext'
import type { DiaryEntry, MoodLevel } from '../types/sheetlog'
import { getCalendarGrid, getDaysInMonth } from '../utils/date'
import { MoodIcon } from './MoodIcons'

interface DiaryCalendarCardProps {
  diary: DiaryEntry[]
  today: string
  selectedDate: string | null
  viewYear: number
  viewMonth: number // 0-indexed
  onChangeMonth: (year: number, month: number) => void
  onSelectFilledDate: (date: string) => void
  onSelectEmptyDate: (date: string) => void
}

interface DaySummary {
  count: number
  representativeMood: MoodLevel | null
}

function getRepresentativeMood(entries: DiaryEntry[]): MoodLevel | null {
  // Choose the most frequent non-null mood; tie-break by latest entry's mood
  const withMood = entries.filter((e): e is DiaryEntry & { mood: MoodLevel } => e.mood !== null)
  if (withMood.length === 0) return null
  const counts = new Map<MoodLevel, number>()
  for (const e of withMood) {
    counts.set(e.mood, (counts.get(e.mood) ?? 0) + 1)
  }
  let bestMood: MoodLevel = withMood[0].mood
  let bestCount = 0
  for (const e of withMood) {
    const c = counts.get(e.mood) ?? 0
    if (c > bestCount) {
      bestCount = c
      bestMood = e.mood
    }
  }
  return bestMood
}

function getHeatmapBgClass(count: number): string {
  if (count >= 4) return 'bg-[#C2DEC9] hover:bg-[#B4D5BC]'
  if (count >= 2) return 'bg-[#DCECE1] hover:bg-[#CEE3D4]'
  if (count === 1) return 'bg-[#EFF6F1] hover:bg-[#E2EFE6]'
  return 'hover:bg-[#FAF9F5]'
}

export function DiaryCalendarCard({
  diary,
  today,
  selectedDate,
  viewYear,
  viewMonth,
  onChangeMonth,
  onSelectFilledDate,
  onSelectEmptyDate,
}: DiaryCalendarCardProps) {
  const { lang } = useI18n()
  const [expanded, setExpanded] = useState(true)
  const todayYear = Number(today.slice(0, 4))
  const todayMonth = Number(today.slice(5, 7)) - 1
  const isCurrentMonth = viewYear === todayYear && viewMonth === todayMonth

  const weekdays = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'ja-JP', {
      weekday: 'short',
      timeZone: 'UTC',
    })
    // 2023-01-01 was a Sunday
    return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(Date.UTC(2023, 0, 1 + i))))
  }, [lang])

  const monthHeading = useMemo(() => {
    if (lang === 'en') {
      return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(new Date(Date.UTC(viewYear, viewMonth, 1)))
    }
    return `${viewYear}年 ${viewMonth + 1}月`
  }, [lang, viewYear, viewMonth])

  const shortMonthLabel = useMemo(() => {
    if (lang === 'en') {
      return new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' }).format(
        new Date(Date.UTC(viewYear, viewMonth, 1)),
      )
    }
    return `${viewMonth + 1}月`
  }, [lang, viewYear, viewMonth])

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`

  const dayMap = useMemo(() => {
    const grouped = new Map<string, DiaryEntry[]>()
    for (const entry of diary) {
      if (entry.dateUnknown || !entry.date) continue
      if (!entry.date.startsWith(monthPrefix)) continue
      const list = grouped.get(entry.date) ?? []
      list.push(entry)
      grouped.set(entry.date, list)
    }
    const summary = new Map<string, DaySummary>()
    for (const [date, entries] of grouped.entries()) {
      summary.set(date, {
        count: entries.length,
        representativeMood: getRepresentativeMood(entries),
      })
    }
    return summary
  }, [diary, monthPrefix])

  const totalDays = getDaysInMonth(viewYear, viewMonth)
  const filledDays = dayMap.size
  const ratePercent = totalDays > 0 ? Math.round((filledDays / totalDays) * 100) : 0
  const cells = useMemo(() => getCalendarGrid(viewYear, viewMonth), [viewYear, viewMonth])

  const shiftMonth = (delta: number) => {
    const dt = new Date(viewYear, viewMonth + delta, 1)
    onChangeMonth(dt.getFullYear(), dt.getMonth())
  }

  return (
    <section
      aria-label={lang === 'en' ? 'Monthly calendar' : '月間カレンダー'}
      className="paper-card p-4"
    >
      {/* Header row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label={lang === 'en' ? 'Previous month' : '前の月'}
            className="flex h-7 w-7 items-center justify-center rounded-full text-[#78756E] transition-colors hover:bg-[#F3F1EB] hover:text-[#232220]"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>
          <span className="min-w-[92px] text-center text-[13.5px] font-medium tabular-nums text-[#232220]">
            {monthHeading}
          </span>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label={lang === 'en' ? 'Next month' : '次の月'}
            className="flex h-7 w-7 items-center justify-center rounded-full text-[#78756E] transition-colors hover:bg-[#F3F1EB] hover:text-[#232220]"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {!isCurrentMonth && (
            <button
              type="button"
              onClick={() => onChangeMonth(todayYear, todayMonth)}
              className="rounded-full bg-[#EFEDE7] px-2.5 py-0.5 text-[11px] text-[#78756E] transition-colors hover:bg-[#E5E2DA] hover:text-[#232220]"
            >
              {lang === 'en' ? 'Today' : '今月'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            aria-label={
              lang === 'en'
                ? expanded
                  ? 'Collapse calendar'
                  : 'Expand calendar'
                : expanded
                  ? 'カレンダーを折りたたむ'
                  : 'カレンダーを開く'
            }
            className="flex h-7 w-7 items-center justify-center rounded-full text-[#8A877F] transition-colors hover:bg-[#F3F1EB] hover:text-[#232220]"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              className={`transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
        </div>
      </div>

      {/* Writing rate progress bar */}
      <div className="mt-3">
        <div className="flex items-center justify-between text-[11.5px] text-[#78756E]">
          <span>
            {lang === 'en'
              ? isCurrentMonth
                ? 'This month'
                : `${shortMonthLabel} activity`
              : isCurrentMonth
                ? '今月の記入率'
                : `${shortMonthLabel}の記入率`}
          </span>
          <span className="tabular-nums">
            {lang === 'en'
              ? `${filledDays} / ${totalDays} days (${ratePercent}%)`
              : `${isCurrentMonth ? '今月' : shortMonthLabel} ${filledDays} / ${totalDays}日（${ratePercent}%）`}
          </span>
        </div>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EFECE4]">
          <div
            className="h-full rounded-full bg-[#5B7B6F] transition-[width] duration-300"
            style={{ width: `${Math.min(100, ratePercent)}%` }}
          />
        </div>
      </div>

      {/* Collapsible day grid */}
      {expanded && (
        <div className="mt-3.5 border-t border-[#F0EEE7] pt-3">
          <div className="grid grid-cols-7 pb-1 text-center text-[10.5px] text-[#A5A29A]">
            {weekdays.map((wd) => (
              <span key={wd}>{wd}</span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell) => {
              if (!cell.inMonth) {
                return (
                  <div
                    key={cell.date}
                    className="flex h-[46px] flex-col items-center justify-start pt-1 text-[11px] tabular-nums text-[#D8D5CD]"
                  >
                    {cell.day}
                  </div>
                )
              }

              const info = dayMap.get(cell.date)
              const count = info?.count ?? 0
              const isToday = cell.date === today
              const isSelected = cell.date === selectedDate
              const heatmapBg =
                count > 0 ? getHeatmapBgClass(count) : isToday ? 'bg-[#FAF9F5] hover:bg-[#F1F5F2]' : 'hover:bg-[#FAF9F5]'
              const ringClass = isSelected
                ? 'ring-2 ring-[#1F2421]/70'
                : isToday
                  ? 'ring-[1.5px] ring-[#1D6F42]'
                  : ''
              const cellLabel =
                lang === 'en'
                  ? info
                    ? `${cell.date}: ${info.count} ${info.count === 1 ? 'entry' : 'entries'}`
                    : `${cell.date}: 0 entries (write entry)`
                  : info
                    ? `${cell.date}: ${info.count}件`
                    : `${cell.date}: 0件（この日の日記を書く）`

              return (
                <button
                  key={cell.date}
                  type="button"
                  onClick={() =>
                    info ? onSelectFilledDate(cell.date) : onSelectEmptyDate(cell.date)
                  }
                  title={cellLabel}
                  aria-label={cellLabel}
                  className={`relative flex h-[46px] flex-col items-center justify-between rounded-[10px] py-1 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D6F42]/45 ${heatmapBg} ${ringClass}`}
                >
                  <span
                    className={`text-[11px] leading-none tabular-nums ${
                      isToday
                        ? 'font-semibold text-[#1D6F42]'
                        : info
                          ? 'font-medium text-[#1F2421]'
                          : 'text-[#8A877F]'
                    }`}
                  >
                    {cell.day}
                  </span>

                  {info ? (
                    <>
                      {info.representativeMood !== null ? (
                        <MoodIcon
                          level={info.representativeMood}
                          size={15}
                          active={info.representativeMood === 5}
                        />
                      ) : (
                        <span
                          className="mb-1 h-1.5 w-1.5 rounded-full bg-[#1D6F42]"
                          aria-hidden="true"
                        />
                      )}
                      {info.count > 1 && (
                        <span className="absolute top-0.5 right-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-white/80 px-0.5 text-[9px] font-medium leading-none tabular-nums text-[#1F2421]">
                          {info.count}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="h-[15px]" aria-hidden="true" />
                  )}
                </button>
              )
            })}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-[10.5px] text-[#8A877F]">
            <div
              className="inline-flex items-center gap-1"
              aria-label={lang === 'en' ? 'Entry count legend' : '投稿件数の濃淡凡例'}
            >
              <span>{lang === 'en' ? 'Less' : '少'}</span>
              <span
                className="h-2.5 w-2.5 rounded-[3px] border border-[#1D6F42]/15 bg-[#EFF6F1]"
                title={lang === 'en' ? '1 entry' : '1件'}
                aria-hidden="true"
              />
              <span
                className="h-2.5 w-2.5 rounded-[3px] border border-[#1D6F42]/15 bg-[#DCECE1]"
                title={lang === 'en' ? '2–3 entries' : '2〜3件'}
                aria-hidden="true"
              />
              <span
                className="h-2.5 w-2.5 rounded-[3px] border border-[#1D6F42]/15 bg-[#C2DEC9]"
                title={lang === 'en' ? '4+ entries' : '4件以上'}
                aria-hidden="true"
              />
              <span>{lang === 'en' ? 'More' : '多'}</span>
            </div>
            <p className="text-right text-[#A5A29A]">
              {lang === 'en'
                ? 'Tap filled day to filter · Tap empty day to write'
                : '記入日タップで絞込 ／ 未記入日タップで新規作成'}
            </p>
          </div>
        </div>
      )}
    </section>
  )
}
