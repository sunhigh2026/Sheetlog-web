import { useEffect } from 'react'
import { CHANGELOG_ENTRIES } from '../data/changelog'
import { useI18n } from '../i18n/I18nContext'

interface ChangelogModalProps {
  open: boolean
  onClose: () => void
}

function formatChangelogDate(dateStr: string, lang: 'ja' | 'en'): string {
  const parts = dateStr.split('-').map(Number)
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return dateStr
  if (lang === 'en') {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])))
  }
  return `${parts[0]}/${String(parts[1]).padStart(2, '0')}/${String(parts[2]).padStart(2, '0')}`
}

export function ChangelogModal({ open, onClose }: ChangelogModalProps) {
  const { lang, t } = useI18n()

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

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-[#232220]/30 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.changelog.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="paper-card popover-enter flex max-h-[85dvh] w-full max-w-[500px] flex-col rounded-t-[24px] rounded-b-none border border-[#E6E2D8] bg-[#FAF9F5] shadow-xl sm:my-auto sm:rounded-[18px]">
        <div className="flex items-center justify-between border-b border-[#E6E2D8] bg-white px-5 py-4 rounded-t-[24px] sm:rounded-t-[18px]">
          <div>
            <h2 className="text-[15px] font-medium text-[#232220]">{t.changelog.title}</h2>
            <p className="mt-0.5 text-[11.5px] text-[#8A877F]">{t.changelog.subtitle}</p>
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

        <div className="overflow-y-auto px-5 py-4 space-y-3">
          {CHANGELOG_ENTRIES.map((entry, idx) => (
            <article
              key={entry.id}
              className="rounded-2xl border border-[#E6E2D8] bg-white px-4 py-3.5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <time
                  dateTime={entry.date}
                  className="text-[11.5px] tabular-nums text-[#8A877F]"
                >
                  {formatChangelogDate(entry.date, lang)}
                </time>
                {idx === 0 && (
                  <span className="inline-flex items-center rounded-full border border-[#DCE6DF] bg-[#EFF6F1] px-2 py-0.5 text-[10px] font-medium tracking-[0.04em] text-[#1D6F42]">
                    {t.changelog.latestBadge}
                  </span>
                )}
              </div>
              <h3 className="mt-1.5 text-[14px] font-medium leading-snug text-[#232220]">
                {entry.title[lang]}
              </h3>
              <ul className="mt-2 space-y-1 text-[12.5px] leading-[1.6] text-[#5D645E]">
                {entry.items[lang].map((line, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-[#1D6F42]/60" aria-hidden="true" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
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
