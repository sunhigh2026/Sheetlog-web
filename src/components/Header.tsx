import type { HeaderSyncStatus, TabId } from '../types/sheetlog'
import { BrandMark } from './BrandMark'

interface HeaderProps {
  syncStatus: HeaderSyncStatus
  activeTab: TabId
  onSelectTab: (tab: TabId) => void
  onSyncBadgeClick: () => void
}

const DESKTOP_TABS: Array<{ id: TabId; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'diary', label: '日記' },
  { id: 'todo', label: 'ToDo' },
  { id: 'settings', label: '設定' },
]

function SyncBadge({
  status,
  onClick,
}: {
  status: HeaderSyncStatus
  onClick: () => void
}) {
  const config: Record<
    HeaderSyncStatus,
    { label: string; dotClass: string; textClass: string; showDotOnMobile: boolean }
  > = {
    local: {
      label: 'ローカル',
      dotClass: 'bg-[#B8B4AC]',
      textClass: 'text-[#9A978F]',
      showDotOnMobile: false,
    },
    syncing: {
      label: '同期中',
      dotClass: 'border-[1.5px] border-[#5B7B6F] border-t-transparent animate-spin bg-transparent',
      textClass: 'text-[#5B7B6F]',
      showDotOnMobile: true,
    },
    synced: {
      label: '同期済み',
      dotClass: 'bg-[#5B7B6F]',
      textClass: 'text-[#5B7B6F]',
      showDotOnMobile: false,
    },
    unsynced: {
      label: '未同期あり',
      dotClass: 'bg-[#C49245]',
      textClass: 'text-[#9E722E]',
      showDotOnMobile: false,
    },
    offline: {
      label: 'オフライン',
      dotClass: 'bg-[#B85D4B]',
      textClass: 'text-[#9A685D]',
      showDotOnMobile: true,
    },
  }

  const c = config[status]

  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[12.5px] transition-colors hover:bg-[#ECEAE2]/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B7B6F]/35 lg:text-[12px] ${c.textClass}`}
      title={status === 'local' ? '設定からGoogle連携できます' : 'クリックして手動同期'}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${c.dotClass} ${
          c.showDotOnMobile ? 'inline-block' : 'hidden lg:inline-block'
        }`}
        aria-hidden="true"
      />
      <span>{c.label}</span>
    </button>
  )
}

export function Header({
  syncStatus,
  activeTab,
  onSelectTab,
  onSyncBadgeClick,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-[#F7F6F2]/92 backdrop-blur-md lg:border-b lg:border-[#E6E3DA]/70">
      <div className="mx-auto flex h-14 max-w-[600px] items-center justify-between px-4 sm:px-5 lg:h-16 lg:max-w-[1100px] lg:px-8">
        {/* Left: Android-matched icon only on mobile; icon + subtle SheetLog wordmark on PC */}
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          aria-label="SheetLog ホーム"
          className="inline-flex items-center gap-2.5 rounded-xl transition-opacity hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B7B6F]/35"
        >
          <BrandMark size={34} className="lg:h-[30px] lg:w-[30px]" />
          <span className="hidden font-brand text-[18px] font-medium tracking-[0.05em] text-[#232220] lg:inline">
            SheetLog
          </span>
        </button>

        {/* Center (PC >= 1024px only): minimal underline text navigation */}
        <nav
          aria-label="メインナビゲーション"
          className="hidden h-full items-center gap-7 lg:flex"
        >
          {DESKTOP_TABS.map((tab) => {
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`relative flex h-full items-center px-0.5 text-[13.5px] transition-colors focus:outline-none focus-visible:text-[#232220] ${
                  isActive
                    ? 'font-medium text-[#232220]'
                    : 'text-[#8A877F] hover:text-[#232220]'
                }`}
              >
                <span>{tab.label}</span>
                {isActive && (
                  <span
                    className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[#232220]"
                    aria-hidden="true"
                  />
                )}
              </button>
            )
          })}
        </nav>

        {/* Right: Quiet sync status */}
        <SyncBadge status={syncStatus} onClick={onSyncBadgeClick} />
      </div>
    </header>
  )
}
