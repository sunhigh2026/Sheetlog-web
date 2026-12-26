import { useMemo, useState } from 'react'
import { DiaryCard } from '../components/DiaryCard'
import { MoodIcon } from '../components/MoodIcons'
import { MOOD_LIST, type DiaryEntry, type MoodLevel } from '../types/sheetlog'
import { formatDisplayDate } from '../utils/date'

interface DiaryViewProps {
  diary: DiaryEntry[]
  availableTags: string[]
  onEditDiary: (entry: DiaryEntry) => void
  onDeleteDiary: (id: string) => void
}

export function DiaryView({
  diary,
  availableTags,
  onEditDiary,
  onDeleteDiary,
}: DiaryViewProps) {
  const [query, setQuery] = useState('')
  const [activeTag, setActiveTag] = useState<string | null>(null)
  const [activeMood, setActiveMood] = useState<MoodLevel | null>(null)

  const hasFilter = Boolean(query.trim() || activeTag || activeMood !== null)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return diary.filter((entry) => {
      if (activeTag && !entry.tags.includes(activeTag)) return false
      if (activeMood !== null && entry.mood !== activeMood) return false
      if (!q) return true
      const inBody = entry.body.toLowerCase().includes(q)
      const inTags = entry.tags.some((t) => t.toLowerCase().includes(q))
      const inDate = entry.date.includes(q)
      return inBody || inTags || inDate
    })
  }, [diary, query, activeTag, activeMood])

  const groupedByDate = useMemo(() => {
    const groups: Array<{ date: string; entries: DiaryEntry[] }> = []
    for (const entry of filtered) {
      const last = groups[groups.length - 1]
      if (last && last.date === entry.date) {
        last.entries.push(entry)
      } else {
        groups.push({ date: entry.date, entries: [entry] })
      }
    }
    return groups
  }, [filtered])

  const usedTags = useMemo(() => {
    const tagSet = new Set<string>()
    diary.forEach((d) => d.tags.forEach((t) => tagSet.add(t)))
    return availableTags.filter((t) => tagSet.has(t))
  }, [diary, availableTags])

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5">
      <div className="flex items-baseline justify-between px-1">
        <h1 className="text-[16px] font-medium tracking-[0.03em] text-[#232220]">日記</h1>
        <span className="text-[12px] tabular-nums text-[#A5A29A]">
          {filtered.length}件{hasFilter ? ` / 全${diary.length}件` : ''}
        </span>
      </div>

      {/* Filter toolbar: Search + Mood + Tag */}
      <div className="space-y-3">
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
            className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[#A5A29A]"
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
            placeholder="本文・タグで検索…"
            aria-label="日記を本文やタグで検索"
            className="h-11 w-full rounded-[14px] border border-[#E6E3DA] bg-white pr-9 pl-10 text-[14px] text-[#232220] placeholder:text-[#B0ADA5] transition-colors focus:border-[#C5C1B6] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="検索をクリア"
              className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-[12px] text-[#A5A29A] hover:bg-[#F4F2EC] hover:text-[#232220]"
            >
              ✕
            </button>
          )}
        </div>

        {/* Mood filter row */}
        <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto py-0.5">
          <button
            type="button"
            onClick={() => setActiveMood(null)}
            className={`inline-flex h-7 shrink-0 items-center rounded-full border px-2.5 text-[12px] transition-colors focus:outline-none ${
              activeMood === null
                ? 'border-[#232220] bg-[#232220] font-medium text-white'
                : 'border-[#E6E3DA] bg-white text-[#78756E] hover:border-[#CFCBC1]'
            }`}
          >
            気分：すべて
          </button>
          {MOOD_LIST.map((m) => {
            const selected = activeMood === m.level
            const isBest = m.level === 5
            return (
              <button
                key={m.level}
                type="button"
                onClick={() => setActiveMood(selected ? null : m.level)}
                className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[12px] transition-colors focus:outline-none ${
                  selected
                    ? isBest
                      ? 'border-[#F1D8C5] bg-[#FDF0E6] font-medium text-[#B66843]'
                      : 'border-[#DCD8CE] bg-[#F3F1EB] font-medium text-[#232220]'
                    : 'border-[#E6E3DA] bg-white text-[#78756E] hover:border-[#CFCBC1]'
                }`}
              >
                <MoodIcon level={m.level} size={14} active={selected} />
                <span>{m.label}</span>
              </button>
            )
          })}
        </div>

        {/* Tag filter strip */}
        {usedTags.length > 0 && (
          <div className="no-scrollbar flex flex-nowrap items-center gap-1.5 overflow-x-auto py-0.5">
            <button
              type="button"
              onClick={() => setActiveTag(null)}
              className={`inline-flex h-7 shrink-0 items-center rounded-full border px-2.5 text-[12px] transition-colors focus:outline-none ${
                activeTag === null
                  ? 'border-[#5B7B6F]/60 bg-[#EEF3F1] font-medium text-[#3F5C51]'
                  : 'border-[#E6E3DA] bg-white text-[#78756E] hover:border-[#CFCBC1]'
              }`}
            >
              タグ：すべて
            </button>
            {usedTags.map((tag) => {
              const selected = activeTag === tag
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setActiveTag(selected ? null : tag)}
                  className={`inline-flex h-7 shrink-0 items-center rounded-full border px-2.5 text-[12px] transition-colors focus:outline-none ${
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

      {/* Chronological date-grouped diary feed */}
      {groupedByDate.length === 0 ? (
        <p className="py-12 text-center text-[13.5px] text-[#9A978F]">
          {diary.length === 0
            ? 'まだ日記の記録がありません'
            : '条件に一致する日記が見つかりませんでした'}
        </p>
      ) : (
        <div className="space-y-6">
          {groupedByDate.map((group) => (
            <section key={group.date} aria-label={group.date}>
              <h2 className="mb-2.5 px-1 text-[12px] font-medium tracking-[0.03em] text-[#8A877F]">
                {formatDisplayDate(group.date, true)}
              </h2>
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
  )
}
