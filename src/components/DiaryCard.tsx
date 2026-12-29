import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n/I18nContext'
import type { DiaryEntry } from '../types/sheetlog'
import { MoodBadge } from './MoodIcons'

interface DiaryCardProps {
  entry: DiaryEntry
  showDate?: boolean
  onEdit?: (entry: DiaryEntry) => void
  onDelete?: (id: string) => void
}

function formatEntryDateLabel(entry: DiaryEntry, lang: 'ja' | 'en'): string {
  if (entry.dateUnknown || !entry.date) return ''
  if (lang === 'en') {
    const [y, m, d] = entry.date.split('-').map(Number)
    if (y && m && d) {
      const dt = new Date(Date.UTC(y, m - 1, d))
      const formatted = new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        weekday: 'short',
        timeZone: 'UTC',
      }).format(dt)
      return entry.time ? `${formatted} · ${entry.time}` : formatted
    }
  }
  return entry.time ? `${entry.date}（${entry.weekday}） ${entry.time}` : `${entry.date}（${entry.weekday}）`
}

export function DiaryCard({ entry, showDate = false, onEdit, onDelete }: DiaryCardProps) {
  const { lang, t } = useI18n()
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)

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

  const hasTime = !entry.dateUnknown && (showDate ? Boolean(entry.date) : Boolean(entry.time))

  return (
    <article className="paper-card px-5 py-4 transition-colors hover:border-[#DCD8CE]">
      {/* Subtle metadata row (sibling to edit button, avoiding nested interactive controls) */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-h-[20px] flex-wrap items-center gap-2 text-[12px] text-[#9A978F]">
          {hasTime && (
            <time className="tabular-nums">
              {showDate ? formatEntryDateLabel(entry, lang) : entry.time}
            </time>
          )}
          {hasTime && entry.mood !== null && (
            <span className="text-[#DCD8CE]" aria-hidden="true">
              ·
            </span>
          )}
          {entry.mood !== null && <MoodBadge level={entry.mood} />}
        </div>

        {(onEdit || onDelete) && (
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setMenuOpen((v) => !v)
                setConfirmDelete(false)
              }}
              aria-label={lang === 'en' ? 'Actions menu' : '操作メニュー'}
              aria-expanded={menuOpen}
              className="flex h-6 w-6 items-center justify-center rounded-md text-[#C5C2BA] transition-colors hover:bg-[#F4F2EC] hover:text-[#78756E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B7B6F]/35"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <circle cx="5.5" cy="12" r="1.5" />
                <circle cx="12" cy="12" r="1.5" />
                <circle cx="18.5" cy="12" r="1.5" />
              </svg>
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-7 z-20 min-w-[136px] rounded-xl border border-[#E6E3DA] bg-white py-1 shadow-[0_6px_18px_rgba(35,34,32,0.08)]"
              >
                {confirmDelete && onDelete ? (
                  <div className="px-2.5 py-1.5">
                    <p className="mb-1.5 text-[11.5px] text-[#8E5332]">
                      {lang === 'en' ? 'Delete entry?' : '削除しますか？'}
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
                          onDelete(entry.id)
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
                          onEdit(entry)
                        }}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12.5px] text-[#232220] transition-colors hover:bg-[#FAF9F5]"
                      >
                        {t.common.edit}
                      </button>
                    )}
                    {entry.body.trim() && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false)
                          const url = `https://x.com/intent/tweet?text=${encodeURIComponent(entry.body.trim())}`
                          window.open(url, '_blank', 'noopener,noreferrer')
                        }}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12.5px] text-[#232220] transition-colors hover:bg-[#FAF9F5]"
                      >
                        <svg
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="currentColor"
                          aria-hidden="true"
                          className="shrink-0 text-[#5B5852]"
                        >
                          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                        </svg>
                        <span>{t.diary.postToX}</span>
                      </button>
                    )}
                    {onDelete && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => setConfirmDelete(true)}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12.5px] text-[#B85D4B] transition-colors hover:bg-[#FDF6F3]"
                      >
                        {t.common.delete}
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main prose — semantic button when editable, no nested buttons */}
      {onEdit ? (
        <button
          type="button"
          onClick={() => onEdit(entry)}
          className="mt-2.5 block w-full rounded-lg text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B7B6F]/35"
        >
          {entry.body.trim() ? (
            <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-[#232220]">
              {entry.body}
            </p>
          ) : (
            <p className="text-[14px] text-[#A5A29A]">
              {lang === 'en' ? '(No text)' : '（本文なし）'}
            </p>
          )}
          {entry.tags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {entry.tags.map((tag) => (
                <span key={tag} className="text-[12px] text-[#9A978F]">
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </button>
      ) : (
        <div className="mt-2.5">
          {entry.body.trim() ? (
            <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-[#232220]">
              {entry.body}
            </p>
          ) : (
            <p className="text-[14px] text-[#A5A29A]">
              {lang === 'en' ? '(No text)' : '（本文なし）'}
            </p>
          )}
          {entry.tags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {entry.tags.map((tag) => (
                <span key={tag} className="text-[12px] text-[#9A978F]">
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </article>
  )
}
