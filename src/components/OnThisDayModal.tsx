import { useEffect, useMemo, useState } from 'react'
import { useI18n } from '../i18n/I18nContext'
import { MOOD_LIST, type DiaryEntry } from '../types/sheetlog'
import {
  formatDisplayDate,
  getPreviousMonthSameDate,
  getPreviousYearSameDate,
  parseDateParts,
} from '../utils/date'
import { MoodIcon } from './MoodIcons'

interface OnThisDayModalProps {
  open: boolean
  loading: boolean
  today: string
  diary: DiaryEntry[]
  onSelectDate: (date: string) => void
  onClose: () => void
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

export function OnThisDayModal({
  open,
  loading,
  today,
  diary,
  onSelectDate,
  onClose,
}: OnThisDayModalProps) {
  const { lang, t } = useI18n()
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({})

  useEffect(() => {
    if (!open) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [open, onClose])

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

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-[#232220]/30 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.onThisDay.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="paper-card popover-enter flex max-h-[85dvh] w-full max-w-[500px] flex-col rounded-t-[24px] rounded-b-none border border-[#E6E2D8] bg-[#FAF9F5] shadow-xl sm:my-auto sm:rounded-[18px]">
        <div className="flex items-center justify-between rounded-t-[24px] border-b border-[#E6E2D8] bg-white px-5 py-4 sm:rounded-t-[18px]">
          <div className="flex items-center gap-2">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-[#1D6F42]"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
            <h2 className="text-[15px] font-medium text-[#232220]">{t.onThisDay.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#A5A29A] transition-colors hover:bg-[#FAF9F5] hover:text-[#232220]"
            aria-label={t.common.close}
          >
            ✕
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          {loading && groups.length === 0 ? (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center justify-center gap-2 py-10 text-[13px] text-[#78756E]"
            >
              <span
                className="h-3.5 w-3.5 animate-spin rounded-full border-[1.8px] border-[#1D6F42] border-t-transparent"
                aria-hidden="true"
              />
              <span>{t.onThisDay.loading}</span>
            </div>
          ) : groups.length === 0 ? (
            <p className="py-10 text-center text-[13.5px] leading-relaxed text-[#78756E]">
              {t.onThisDay.emptyMessage}
            </p>
          ) : (
            <div className="space-y-4">
              {loading && (
                <div className="flex items-center gap-2 px-1 text-[11.5px] text-[#8A877F]">
                  <span
                    className="h-3 w-3 animate-spin rounded-full border-[1.6px] border-[#1D6F42] border-t-transparent"
                    aria-hidden="true"
                  />
                  <span>{t.onThisDay.loading}</span>
                </div>
              )}

              {groups.map((group) => {
                const isExpanded = Boolean(expandedKeys[group.key])
                const visibleEntries = isExpanded ? group.entries : group.entries.slice(0, 2)
                const hiddenCount = group.entries.length - 2

                return (
                  <section
                    key={group.key}
                    className="rounded-2xl border border-[#E6E2D8] bg-white px-4 py-3.5"
                  >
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
                        onClick={() => {
                          onSelectDate(group.date)
                          onClose()
                        }}
                        className="text-[11.5px] font-medium text-[#1D6F42] transition-colors hover:text-[#165934]"
                      >
                        {t.onThisDay.viewDay} →
                      </button>
                    </div>

                    <div className="mt-2.5 divide-y divide-[#F0EEE7]">
                      {visibleEntries.map((entry) => {
                        const moodMeta =
                          entry.mood !== null && entry.mood !== undefined
                            ? MOOD_LIST.find((m) => m.level === entry.mood)
                            : null

                        return (
                          <div key={entry.id} className="py-2.5 first:pt-1 last:pb-0">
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
                            <p className="whitespace-pre-wrap break-words text-[13.5px] leading-[1.65] text-[#232220]">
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
                      <div className="mt-2 border-t border-[#F0EEE7] pt-2">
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
                  </section>
                )
              })}
            </div>
          )}
        </div>

        <div className="flex justify-end border-t border-[#E6E2D8] bg-white px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:rounded-b-[18px] sm:pb-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[#232220] px-4 py-2 text-[12.5px] font-medium text-white transition-colors hover:bg-[#353431]"
          >
            {t.common.close}
          </button>
        </div>
      </div>
    </div>
  )
}
