import { useEffect, useRef, useState } from 'react'
import type { DiaryEntry } from '../types/sheetlog'
import { MoodBadge } from './MoodIcons'

interface DiaryCardProps {
  entry: DiaryEntry
  showDate?: boolean
  onEdit?: (entry: DiaryEntry) => void
  onDelete?: (id: string) => void
}

export function DiaryCard({ entry, showDate = false, onEdit, onDelete }: DiaryCardProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!menuOpen) return
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKey)
    }
  }, [menuOpen])

  return (
    <article
      onClick={() => onEdit?.(entry)}
      role={onEdit ? 'button' : undefined}
      tabIndex={onEdit ? 0 : undefined}
      onKeyDown={(e) => {
        if (onEdit && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault()
          onEdit(entry)
        }
      }}
      className={`paper-card px-5 py-4 transition-colors hover:border-[#DCD8CE] ${
        onEdit ? 'cursor-pointer' : ''
      }`}
    >
      {/* Subtle metadata row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#9A978F]">
          <time className="tabular-nums">
            {showDate ? `${entry.date}（${entry.weekday}） ${entry.time}` : entry.time}
          </time>
          <span className="text-[#DCD8CE]" aria-hidden="true">
            ·
          </span>
          <MoodBadge level={entry.mood} />
        </div>

        {(onEdit || onDelete) && (
          <div ref={menuRef} className="relative" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="操作メニュー"
              aria-expanded={menuOpen}
              className="flex h-6 w-6 items-center justify-center rounded-md text-[#C5C2BA] transition-colors hover:bg-[#F4F2EC] hover:text-[#78756E] focus:outline-none"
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
                className="absolute right-0 top-7 z-20 min-w-[116px] rounded-xl border border-[#E6E3DA] bg-white py-1 shadow-[0_6px_18px_rgba(35,34,32,0.08)]"
              >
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
                    編集する
                  </button>
                )}
                {onDelete && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false)
                      onDelete(entry.id)
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12.5px] text-[#B85D4B] transition-colors hover:bg-[#FDF6F3]"
                  >
                    削除する
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main prose — undisputed protagonist */}
      <p className="mt-2.5 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-[#232220]">
        {entry.body}
      </p>

      {/* Quiet tags footer */}
      {entry.tags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {entry.tags.map((tag) => (
            <span key={tag} className="text-[12px] text-[#9A978F]">
              #{tag}
            </span>
          ))}
        </div>
      )}
    </article>
  )
}
