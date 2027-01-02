import { useEffect, useMemo, useRef, useState } from 'react'
import { DiaryCalendarCard } from '../components/DiaryCalendarCard'
import { DiaryCard } from '../components/DiaryCard'
import { MoodIcon } from '../components/MoodIcons'
import { OnThisDayModal } from '../components/OnThisDayModal'
import { useI18n } from '../i18n/I18nContext'
import { MOOD_LIST, type DiaryEntry, type MoodLevel } from '../types/sheetlog'
import {
  formatDiariesForAi,
  formatDisplayDate,
  getStartOfWeekDate,
  parseDateParts,
} from '../utils/date'
import { trackEvent } from '../utils/analytics'

interface DiaryViewProps {
  today: string
  diary: DiaryEntry[]
  availableTags: string[]
  initialDate?: string | null
  onConsumeInitialDate?: () => void
  onEditDiary: (entry: DiaryEntry) => void
  onDeleteDiary: (id: string) => void
  onComposeForDate: (date: string) => void
  onRequestLoadYear: (year: number) => void
  onRequestLoadOnThisDay?: () => Promise<void>
  onNotify: (text: string) => void
}

function formatLocalizedDate(dateStr: string, lang: 'ja' | 'en', withYear = false): string {
  if (lang === 'ja') return formatDisplayDate(dateStr, withYear)
  const { year, month, day } = parseDateParts(dateStr)
  const dt = new Date(year, month - 1, day)
  if (Number.isNaN(dt.getTime())) return dateStr
  return new Intl.DateTimeFormat('en-US', {
    ...(withYear ? { year: 'numeric' } : {}),
    month: 'short',
    day: 'numeric',
    weekday: 'short',
  }).format(dt)
}

function formatLocalizedMonthLabel(year: number, monthIndex: number, lang: 'ja' | 'en'): string {
  if (lang === 'ja') return `${year}年${monthIndex + 1}月`
  return new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' }).format(
    new Date(year, monthIndex, 1),
  )
}

export function DiaryView({
  today,
  diary,
  availableTags,
  initialDate,
  onConsumeInitialDate,
  onEditDiary,
  onDeleteDiary,
  onComposeForDate,
  onRequestLoadYear,
  onRequestLoadOnThisDay,
  onNotify,
}: DiaryViewProps) {
  const { lang, t } = useI18n()
  const [viewYear, setViewYear] = useState<number>(() =>
    initialDate ? Number(initialDate.slice(0, 4)) : Number(today.slice(0, 4)),
  )
  const [viewMonth, setViewMonth] = useState<number>(() =>
    initialDate ? Number(initialDate.slice(5, 7)) - 1 : Number(today.slice(5, 7)) - 1,
  )
  const [selectedDate, setSelectedDate] = useState<string | null>(() => initialDate ?? null)
  const [query, setQuery] = useState('')
  const [activeTag, setActiveTag] = useState<string | null>(null)
  const [activeMood, setActiveMood] = useState<MoodLevel | null>(null)
  const [onThisDayOpen, setOnThisDayOpen] = useState(false)
  const [onThisDayLoading, setOnThisDayLoading] = useState(false)

  const handleOpenOnThisDay = () => {
    setOnThisDayOpen(true)
    if (onRequestLoadOnThisDay) {
      setOnThisDayLoading(true)
      void onRequestLoadOnThisDay().finally(() => {
        setOnThisDayLoading(false)
      })
    }
  }

  const handleSelectOnThisDayDate = (date: string) => {
    const targetYear = Number(date.slice(0, 4))
    const targetMonth = Number(date.slice(5, 7)) - 1
    if (Number.isInteger(targetYear) && Number.isInteger(targetMonth)) {
      setViewYear(targetYear)
      setViewMonth(targetMonth)
      setSelectedDate(date)
      onRequestLoadYear(targetYear)
    }
  }

  useEffect(() => {
    if (!initialDate) return
    const targetYear = Number(initialDate.slice(0, 4))
    const targetMonth = Number(initialDate.slice(5, 7)) - 1
    if (Number.isInteger(targetYear) && Number.isInteger(targetMonth)) {
      setViewYear(targetYear)
      setViewMonth(targetMonth)
      setSelectedDate(initialDate)
      onRequestLoadYear(targetYear)
    }
    onConsumeInitialDate?.()
  }, [initialDate, onConsumeInitialDate, onRequestLoadYear])

  const [copyMenuOpen, setCopyMenuOpen] = useState(false)
  const copyMenuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!copyMenuOpen) return
    const handleOutside = (e: MouseEvent) => {
      if (copyMenuRef.current && !copyMenuRef.current.contains(e.target as Node)) {
        setCopyMenuOpen(false)
      }
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCopyMenuOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKey)
    }
  }, [copyMenuOpen])

  const hasFilter = Boolean(
    selectedDate || query.trim() || activeTag || activeMood !== null,
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return diary.filter((entry) => {
      if (selectedDate && (entry.dateUnknown || entry.date !== selectedDate)) return false
      if (activeTag && !entry.tags.includes(activeTag)) return false
      if (activeMood !== null && entry.mood !== activeMood) return false
      if (!q) return true
      return (
        entry.body.toLowerCase().includes(q) ||
        entry.tags.some((tg) => tg.toLowerCase().includes(q)) ||
        (!entry.dateUnknown && entry.date.includes(q))
      )
    })
  }, [diary, selectedDate, query, activeTag, activeMood])

  const groupedByDate = useMemo(() => {
    const groups: Array<{ date: string; isUnknown: boolean; entries: DiaryEntry[] }> = []
    const unknownEntries: DiaryEntry[] = []
    for (const entry of filtered) {
      if (entry.dateUnknown || !entry.date) {
        unknownEntries.push(entry)
        continue
      }
      const last = groups[groups.length - 1]
      if (last && !last.isUnknown && last.date === entry.date) {
        last.entries.push(entry)
      } else {
        groups.push({ date: entry.date, isUnknown: false, entries: [entry] })
      }
    }
    if (unknownEntries.length > 0) {
      groups.push({ date: '__unknown__', isUnknown: true, entries: unknownEntries })
    }
    return groups
  }, [filtered])

  const usedTags = useMemo(() => {
    const tagSet = new Set<string>()
    diary.forEach((d) => d.tags.forEach((tg) => tagSet.add(tg)))
    return availableTags.filter((tg) => tagSet.has(tg))
  }, [diary, availableTags])

  const handleChangeMonth = (year: number, month: number) => {
    setViewYear(year)
    setViewMonth(month)
    onRequestLoadYear(year)
  }

  const copyEntries = async (targetEntries: DiaryEntry[], label: string) => {
    setCopyMenuOpen(false)
    if (targetEntries.length === 0) {
      onNotify(lang === 'en' ? `No entries for ${label}` : `${label}の日記がありません`)
      return
    }
    const text = formatDiariesForAi(targetEntries, label)
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      // Fallback textarea copy for older / restricted clipboard contexts
      const el = document.createElement('textarea')
      el.value = text
      el.style.position = 'fixed'
      el.style.opacity = '0'
      document.body.appendChild(el)
      el.select()
      document.execCommand('copy')
      document.body.removeChild(el)
    }
    onNotify(t.diary.copiedToast)
  }

  const handleCopyScope = (scope: 'filtered' | 'week' | 'month') => {
    trackEvent('ai_copy_click', { range: scope })
    if (scope === 'week') {
      const start = getStartOfWeekDate(today)
      const list = diary.filter((e) => !e.dateUnknown && e.date >= start && e.date <= today)
      void copyEntries(list, lang === 'en' ? 'this week' : '今週')
      return
    }
    if (scope === 'month') {
      const prefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`
      const list = diary.filter((e) => !e.dateUnknown && e.date.startsWith(prefix))
      void copyEntries(list, formatLocalizedMonthLabel(viewYear, viewMonth, lang))
      return
    }
    const scopeLabel = selectedDate
      ? formatLocalizedDate(selectedDate, lang, true)
      : hasFilter
        ? lang === 'en'
          ? 'filtered entries'
          : '絞り込み結果'
        : lang === 'en'
          ? 'all entries'
          : 'すべて'
    void copyEntries(filtered, scopeLabel)
  }

  const monthShortLabel =
    lang === 'en'
      ? new Intl.DateTimeFormat('en-US', { month: 'short' }).format(new Date(viewYear, viewMonth, 1))
      : `${viewMonth + 1}月分`

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start lg:gap-8">
      {/* Left Column (sticky on PC): Header + Monthly Calendar + Search & Filters */}
      <div className="space-y-4 lg:sticky lg:top-24">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-baseline gap-2.5">
            <h1 className="text-[16px] font-medium tracking-[0.03em] text-[#232220]">
              {t.diary.title}
            </h1>
            <span className="text-[12px] tabular-nums text-[#A5A29A]">
              {t.diary.count(filtered.length, diary.length, hasFilter)}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={handleOpenOnThisDay}
              className="inline-flex h-7 items-center gap-1 rounded-full border border-[#E6E2D8] bg-white px-2.5 text-[11.5px] text-[#5B5852] transition-colors hover:bg-[#FAF9F5] hover:text-[#1D6F42] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D6F42]/30"
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
              </svg>
              <span>{t.onThisDay.buttonLabel}</span>
            </button>

            {/* 1-tap AI reflection copy button + period menu */}
            <div ref={copyMenuRef} className="relative inline-flex items-center">
            <div className="inline-flex overflow-hidden rounded-full border border-[#E6E3DA] bg-white">
              <button
                type="button"
                onClick={() => handleCopyScope('filtered')}
                className="inline-flex h-7 items-center gap-1 px-2.5 text-[11.5px] text-[#5B5852] transition-colors hover:bg-[#FAF9F5] hover:text-[#232220]"
                title={t.diary.aiCopyTitle}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="9" y="9" width="11" height="11" rx="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
                <span>{t.diary.aiCopy}</span>
              </button>
              <button
                type="button"
                onClick={() => setCopyMenuOpen((v) => !v)}
                aria-label={t.diary.copyScopeAria}
                aria-expanded={copyMenuOpen}
                className="flex h-7 w-6 items-center justify-center border-l border-[#EFECE4] text-[#8A877F] transition-colors hover:bg-[#FAF9F5] hover:text-[#232220]"
              >
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>
            </div>

            {copyMenuOpen && (
              <div className="popover-enter absolute right-0 top-full z-30 mt-1.5 w-[168px] rounded-xl border border-[#E6E3DA] bg-white py-1 shadow-[0_8px_24px_rgba(35,34,32,0.1)]">
                <button
                  type="button"
                  onClick={() => handleCopyScope('filtered')}
                  className="flex w-full px-3 py-1.5 text-left text-[12.5px] text-[#232220] hover:bg-[#FAF9F5]"
                >
                  {t.diary.copyFiltered}
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyScope('week')}
                  className="flex w-full px-3 py-1.5 text-left text-[12.5px] text-[#232220] hover:bg-[#FAF9F5]"
                >
                  {t.diary.copyWeek}
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyScope('month')}
                  className="flex w-full px-3 py-1.5 text-left text-[12.5px] text-[#232220] hover:bg-[#FAF9F5]"
                >
                  {t.diary.copyMonth(monthShortLabel)}
                </button>
              </div>
            )}
          </div>
          </div>
        </div>

        {/* Collapsible Monthly Calendar */}
        <DiaryCalendarCard
          diary={diary}
          today={today}
          selectedDate={selectedDate}
          viewYear={viewYear}
          viewMonth={viewMonth}
          onChangeMonth={handleChangeMonth}
          onSelectFilledDate={(date) =>
            setSelectedDate((prev) => (prev === date ? null : date))
          }
          onSelectEmptyDate={onComposeForDate}
        />
      </div>

      {/* Right Column: Search & Filters + Timeline */}
      <div className="min-w-0 space-y-5">
        {/* Search + Mood + Tag Filters */}
        <div className="space-y-2.5">
          <div className="relative">
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#A5A29A]"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7.5" />
              <path d="m20 20-3.8-3.8" />
            </svg>
            <input
              type="text"
              inputMode="search"
              enterKeyHint="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.diary.searchPlaceholder}
              aria-label={t.diary.searchPlaceholder}
              className="h-10 w-full rounded-[12px] border border-[#E6E3DA] bg-white pr-9 pl-9 text-[13.5px] text-[#232220] placeholder:text-[#B0ADA5] transition-colors focus:border-[#C5C1B6] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label={t.diary.clearFilters}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1 text-[11px] text-[#A5A29A] hover:bg-[#F4F2EC] hover:text-[#232220]"
              >
                ✕
              </button>
            )}
          </div>

          <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto py-0.5">
            {MOOD_LIST.map((m) => {
              const selected = activeMood === m.level
              const isBest = m.level === 5
              return (
                <button
                  key={m.level}
                  type="button"
                  onClick={() => setActiveMood(selected ? null : m.level)}
                  className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-full border px-2 text-[11.5px] transition-colors ${
                    selected
                      ? isBest
                        ? 'border-[#F1D8C5] bg-[#FDF0E6] font-medium text-[#B66843]'
                        : 'border-[#DCD8CE] bg-[#F3F1EB] font-medium text-[#232220]'
                      : 'border-[#E6E3DA] bg-white text-[#78756E] hover:border-[#CFCBC1]'
                  }`}
                >
                  <MoodIcon level={m.level} size={14} active={selected} />
                  <span>{t.moods[m.level]}</span>
                </button>
              )
            })}
          </div>

          {usedTags.length > 0 && (
            <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto py-0.5">
              {usedTags.map((tag) => {
                const selected = activeTag === tag
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setActiveTag(selected ? null : tag)}
                    className={`inline-flex h-7 shrink-0 items-center rounded-full border px-2.5 text-[11.5px] transition-colors ${
                      selected
                        ? 'border-[#5B7B6F]/60 bg-[#EEF3F1] font-medium text-[#3F5C51]'
                        : 'border-[#E6E3DA] bg-white text-[#78756E] hover:border-[#CFCBC1]'
                    }`}
                  >
                    #{tag}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {selectedDate && (
          <div className="flex items-center gap-2 px-1">
            <button
              type="button"
              onClick={() => setSelectedDate(null)}
              className="inline-flex h-7 items-center gap-1.5 rounded-full bg-[#EEF3F1] px-3 text-[12px] font-medium text-[#3F5C51] transition-colors hover:bg-[#E1ECE8]"
            >
              <span>
                {lang === 'en'
                  ? formatLocalizedDate(selectedDate, lang)
                  : `${formatDisplayDate(selectedDate)}を表示中`}
              </span>
              <span aria-hidden="true">× {t.diary.clearFilters}</span>
            </button>
          </div>
        )}

        {groupedByDate.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-[13.5px] text-[#9A978F]">
              {diary.length === 0 ? t.diary.emptyNoEntries : t.diary.emptyNoMatch}
            </p>
            {selectedDate && (
              <button
                type="button"
                onClick={() => onComposeForDate(selectedDate)}
                className="mt-3 inline-flex h-8 items-center gap-1 rounded-full border border-[#E6E3DA] bg-white px-3.5 text-[12px] font-medium text-[#5B7B6F] transition-colors hover:border-[#5B7B6F]/45 hover:bg-[#F1F5F2] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B7B6F]/35"
              >
                <span aria-hidden="true">+</span>
                <span>
                  {lang === 'en'
                    ? `${t.diary.writeForDate} (${formatLocalizedDate(selectedDate, lang)})`
                    : `${formatDisplayDate(selectedDate)}に日記を追加`}
                </span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {groupedByDate.map((group) => (
              <section
                key={group.date}
                aria-label={group.isUnknown ? t.common.unknownDate : group.date}
              >
                <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
                  <div className="flex items-baseline gap-2">
                    <h2 className="text-[12.5px] font-medium tracking-[0.03em] text-[#78756E]">
                      {group.isUnknown
                        ? t.common.unknownDate
                        : formatLocalizedDate(group.date, lang, true)}
                    </h2>
                    <span className="text-[11.5px] tabular-nums text-[#A5A29A]">
                      {lang === 'en'
                        ? `(${group.entries.length})`
                        : `（${group.entries.length}件）`}
                    </span>
                  </div>
                  {!group.isUnknown && (
                    <button
                      type="button"
                      onClick={() => onComposeForDate(group.date)}
                      aria-label={
                        lang === 'en'
                          ? `Add entry for ${formatLocalizedDate(group.date, lang, true)}`
                          : `${formatDisplayDate(group.date, true)}に日記を追加`
                      }
                      className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full border border-[#E6E3DA] bg-white px-2.5 text-[11.5px] font-medium text-[#5B7B6F] transition-colors hover:border-[#5B7B6F]/45 hover:bg-[#F1F5F2] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B7B6F]/35"
                    >
                      <span aria-hidden="true">+</span>
                      <span>{t.tags.add}</span>
                    </button>
                  )}
                </div>
                <div className="space-y-3">
                  {group.entries.map((entry) => (
                    <DiaryCard
                      key={entry.id}
                      entry={entry}
                      onEdit={onEditDiary}
                      onDelete={onDeleteDiary}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      <OnThisDayModal
        open={onThisDayOpen}
        loading={onThisDayLoading}
        today={today}
        diary={diary}
        onSelectDate={handleSelectOnThisDayDate}
        onClose={() => setOnThisDayOpen(false)}
      />
    </div>
  )
}
