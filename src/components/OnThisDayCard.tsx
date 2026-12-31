import { useMemo, useState } from 'react'
import { useI18n } from '../i18n/I18nContext'
import { MOOD_LIST, type DiaryEntry } from '../types/sheetlog'
import {
  formatDisplayDate,
  getPreviousMonthSameDate,
  getPreviousYearSameDate,
  parseDateParts,
} from '../utils/date'
import { MoodIcon } from './MoodIcons'

interface OnThisDayCardProps {
  today: string
  diary: DiaryEntry[]
  onOpenDate: (date: string) => void
}

interface MemoryGroup {
  key: 'lastMonth' | 'lastYear'
  date: string
  label: string
  entries: DiaryEntry[]
}

function formatGroupDate(dateStr: string, lang: 'ja' | 'en'): string {
  if (lang === 'ja') return formatDisplayDate(dateStr, true)
  const { year, month, day } = parseDateParts(dateStr)
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    weekday: 'short',
  }).format(new Date(year, month - 1, day))
}

export function OnThisDayCard({ today, diary, onOpenDate }: OnThisDayCardProps) {
  const { lang, t } = useI18n()
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({})

  const groups = useMemo<MemoryGroup[]>(() => {
    const active = diary.filter(
      (entry) => entry.syncStatus !== 'deleted' && !entry.dateUnknown && entry.date,
    )
    const result: MemoryGroup[] = []

    const lastMonthDate = getPreviousMonthSameDate(today)
    if (lastMonthDate) {
      const entries = active.filter((e) => e.date === lastMonthDate)
      if (entries.length > 0) {
        result.push({
          key: 'lastMonth',
          date: lastMonthDate,
          label: t.onThisDay.lastMonth,
          entries,
        })
      }
    }

    const lastYearDate = getPreviousYearSameDate(today)
    if (lastYearDate) {
      const entries = active.filter((e) => e.date === lastYearDate)
      if (entries.length > 0) {
        result.push({
          key: 'lastYear',
          date: lastYearDate,
          label: t.onThisDay.lastYear,
          entries,
        })
      }
    }

    return result
  }, [diary, today, t.onThisDay.lastMonth, t.onThisDay.lastYear])

  // Zero noise: render nothing at all when there are no matching past entries
  if (groups.length === 0) return null

  return (
    <section
      aria-label={t.onThisDay.title}
      className="mt-7"
    >
      <div className="mb-2.5 flex items-baseline gap-2 px-1">
        <h2 className="text-[12.5px] font-medium tracking-[0.04em] text-[#78756E]">
          {t.onThisDay.title}
        </h2>
      </div>

      <div className="divide-y divide-[#EFECE4] rounded-2xl border border-[#E6E2D8] bg-[#FAF9F5] px-4 py-1 shadow-[0_1px_2px_rgba(31,36,33,0.02)] sm:px-5">
        {groups.map((group) => {
          const isExpanded = Boolean(expandedKeys[group.key])
          const visibleEntries = isExpanded ? group.entries : group.entries.slice(0, 1)
          const hiddenCount = group.entries.length - 1

          return (
            <div key={group.key} className="py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-full border border-[#DCE6DF] bg-[#EFF6F1] px-2 py-0.5 text-[11px] font-medium text-[#1D6F42]">
                    {group.label}
                  </span>
                  <span className="text-[11.5px] tabular-nums text-[#78756E]">
                    {formatGroupDate(group.date, lang)}
                  </span>
                  {group.entries.length > 1 && (
                    <span className="text-[11px] tabular-nums text-[#9A978F]">
                      {t.onThisDay.count(group.entries.length)}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onOpenDate(group.date)}
                  className="text-[11.5px] text-[#5D645E] transition-colors hover:text-[#1D6F42]"
                >
                  {t.onThisDay.viewDay} →
                </button>
              </div>

              <div className="mt-2.5 space-y-2">
                {visibleEntries.map((entry) => {
                  const moodMeta =
                    entry.mood !== null && entry.mood !== undefined
                      ? MOOD_LIST.find((m) => m.level === entry.mood)
                      : null

                  return (
                    <div
                      key={entry.id}
                      className="rounded-xl border border-[#EAE6DC] bg-white px-3.5 py-2.5"
                    >
                      {(entry.time || moodMeta) && (
                        <div className="mb-1 flex items-center gap-2 text-[11px] text-[#8A877F]">
                          {entry.time && <span className="tabular-nums">{entry.time}</span>}
                          {moodMeta && (
                            <span className="inline-flex items-center gap-1 text-[#5D645E]">
                              <MoodIcon level={moodMeta.level} size={13} />
                              <span>{t.moods[moodMeta.level]}</span>
                            </span>
                          )}
                        </div>
                      )}
                      <p className="line-clamp-3 whitespace-pre-wrap break-words text-[13.5px] leading-[1.6] text-[#232220]">
                        {entry.body}
                      </p>
                      {entry.tags.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-[#8A877F]">
                          {entry.tags.map((tag) => (
                            <span key={tag}>#{tag}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>

              {hiddenCount > 0 && (
                <div className="mt-2">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedKeys((prev) => ({
                        ...prev,
                        [group.key]: !prev[group.key],
                      }))
                    }
                    className="text-[11.5px] font-medium text-[#1D6F42]/90 transition-colors hover:text-[#165934]"
                  >
                    {isExpanded ? t.onThisDay.collapse : t.onThisDay.showMore(hiddenCount)}
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
