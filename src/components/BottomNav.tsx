import type { TabId } from '../types/sheetlog'

interface BottomNavProps {
  activeTab: TabId
  onSelectTab: (tab: TabId) => void
  incompleteTodoCount: number
}

function NavIcon({ id, active }: { id: TabId; active: boolean }) {
  const sw = active ? 1.75 : 1.5
  switch (id) {
    case 'home':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19v-8.5Z" />
          <path d="M9.5 20.5V14h5v6.5" />
        </svg>
      )
    case 'diary':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 4.5h11a1.5 1.5 0 0 1 1.5 1.5v13a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 19V6A1.5 1.5 0 0 1 6 4.5Z" />
          <path d="M8.5 9h7" />
          <path d="M8.5 13h7" />
          <path d="M8.5 17h4.5" />
        </svg>
      )
    case 'todo':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="7" cy="8" r="2.2" />
          <path d="M12 8h7.5" />
          <circle cx="7" cy="16" r="2.2" />
          <path d="M12 16h7.5" />
        </svg>
      )
    case 'settings':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a1.9 1.9 0 1 1-2.69 2.69l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a1.9 1.9 0 1 1-3.8 0v-.09A1.65 1.65 0 0 0 9.4 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a1.9 1.9 0 1 1-2.69-2.69l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3.6a1.9 1.9 0 1 1 0-3.8h.09A1.65 1.65 0 0 0 5.2 9.4a1.65 1.65 0 0 0-.33-1.82l-.06-.06a1.9 1.9 0 1 1 2.69-2.69l.06.06a1.65 1.65 0 0 0 1.82.33H9.4a1.65 1.65 0 0 0 1-1.51V3.6a1.9 1.9 0 1 1 3.8 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a1.9 1.9 0 1 1 2.69 2.69l-.06.06a1.65 1.65 0 0 0-.33 1.82V9.4a1.65 1.65 0 0 0 1.51 1H21a1.9 1.9 0 1 1 0 3.8h-.09a1.65 1.65 0 0 0-1.51 1Z" />
        </svg>
      )
  }
}

const ITEMS: Array<{ id: TabId; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'diary', label: '日記' },
  { id: 'todo', label: 'ToDo' },
  { id: 'settings', label: '設定' },
]

export function BottomNav({ activeTab, onSelectTab, incompleteTodoCount }: BottomNavProps) {
  return (
    <nav
      aria-label="モバイルナビゲーション"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E6E3DA] bg-[#F7F6F2]/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
    >
      <div className="mx-auto grid h-14 max-w-[600px] grid-cols-4">
        {ITEMS.map((item) => {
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
                    aria-label={`未完了 ${incompleteTodoCount}件`}
                  >
                    {incompleteTodoCount > 9 ? '9+' : incompleteTodoCount}
                  </span>
                )}
              </span>
              <span className={`text-[10px] ${active ? 'font-medium' : 'font-normal'}`}>
                {item.label}
              </span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
