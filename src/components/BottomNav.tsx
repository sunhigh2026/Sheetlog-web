import { useI18n } from '../i18n/I18nContext'
import type { TabId } from '../types/sheetlog'

interface BottomNavProps {
  activeTab: TabId
  onSelectTab: (tab: TabId) => void
  incompleteTodoCount: number
  hasUnreadChangelog?: boolean
  embedded?: boolean
}

function NavIcon({ id, active }: { id: TabId; active: boolean }) {
  switch (id) {
    case 'home':
      // 丸＋ (Circle plus) matching Android app
      return active ? (
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="9.5" fill="#232220" />
          <path d="M12 8.2v7.6M8.2 12h7.6" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      ) : (
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9.2" />
          <path d="M12 8.5v7M8.5 12h7" />
        </svg>
      )
    case 'diary':
      // 開いた本 (Open book) matching Android app
      return (
        <svg
          width="21"
          height="21"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={active ? 1.8 : 1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 6.8C10.3 5.4 7.7 4.8 4.2 5.2v12.8c3.4-.4 6 .2 7.8 1.6 1.8-1.4 4.4-2 7.8-1.6V5.2c-3.5-.4-6.1.2-7.8 1.6Z" />
          <path d="M12 6.8v12.8" />
        </svg>
      )
    case 'todo':
      // 丸チェック (Circle check) matching Android app
      return active ? (
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="9.5" fill="#232220" />
          <path d="M8.3 12.2 10.9 14.8 15.8 9.6" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9.2" />
          <path d="M8.5 12.2 10.9 14.6 15.6 9.8" />
        </svg>
      )
    case 'settings':
      // 歯車 (Gear) matching Android app
      return (
        <svg
          width="21"
          height="21"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={active ? 1.8 : 1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a1.9 1.9 0 1 1-2.69 2.69l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a1.9 1.9 0 1 1-3.8 0v-.09A1.65 1.65 0 0 0 9.4 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a1.9 1.9 0 1 1-2.69-2.69l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3.6a1.9 1.9 0 1 1 0-3.8h.09A1.65 1.65 0 0 0 5.2 9.4a1.65 1.65 0 0 0-.33-1.82l-.06-.06a1.9 1.9 0 1 1 2.69-2.69l.06.06a1.65 1.65 0 0 0 1.82.33H9.4a1.65 1.65 0 0 0 1-1.51V3.6a1.9 1.9 0 1 1 3.8 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a1.9 1.9 0 1 1 2.69 2.69l-.06.06a1.65 1.65 0 0 0-.33 1.82V9.4a1.65 1.65 0 0 0 1.51 1H21a1.9 1.9 0 1 1 0 3.8h-.09a1.65 1.65 0 0 0-1.51 1Z" />
        </svg>
      )
  }
}

export function BottomNav({
  activeTab,
  onSelectTab,
  incompleteTodoCount,
  hasUnreadChangelog = false,
  embedded = false,
}: BottomNavProps) {
  const { lang, t } = useI18n()
  const items: Array<{ id: TabId; label: string }> = [
    { id: 'home', label: t.nav.home },
    { id: 'diary', label: t.nav.diary },
    { id: 'todo', label: t.nav.todo },
    { id: 'settings', label: t.nav.settings },
  ]

  return (
    <nav
      aria-label={lang === 'en' ? 'Mobile navigation' : 'モバイルナビゲーション'}
      className={
        embedded
          ? 'border-t border-[#E6E3DA] bg-[#F7F6F2]/95 backdrop-blur-sm'
          : 'fixed inset-x-0 bottom-0 z-30 border-t border-[#E6E3DA] bg-[#F7F6F2]/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden'
      }
    >
      <div className="mx-auto grid h-[58px] max-w-[600px] grid-cols-4">
        {items.map((item) => {
          const active = activeTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors focus:outline-none ${
                active ? 'text-[#232220]' : 'text-[#A5A29A]'
              }`}
            >
              <span className="relative">
                <NavIcon id={item.id} active={active} />
                {item.id === 'todo' && incompleteTodoCount > 0 && (
                  <span
                    className="absolute -right-2 -top-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[#5B7B6F] px-1 text-[9px] font-medium text-white"
                    aria-label={t.todo.incompleteCount(incompleteTodoCount)}
                  >
                    {incompleteTodoCount > 9 ? '9+' : incompleteTodoCount}
                  </span>
                )}
                {item.id === 'settings' && hasUnreadChangelog && (
                  <span
                    className="absolute -right-1 -top-0.5 h-[7px] w-[7px] rounded-full bg-[#1D6F42] ring-[1.5px] ring-[#F7F6F2]"
                    aria-label={t.changelog.newBadge}
                  />
                )}
              </span>
              <span className={`text-[10px] leading-tight ${active ? 'font-medium' : 'font-normal'}`}>
                {item.label}
              </span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
