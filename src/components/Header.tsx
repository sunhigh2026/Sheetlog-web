import type { HeaderSyncStatus, TabId } from '../types/sheetlog'

interface HeaderProps {
  streakDays: number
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
    { label: string; dotClass: string; textClass: string }
  > = {
    local: {
      label: 'ローカル',
      dotClass: 'bg-[#B8B4AC]',
      textClass: 'text-[#8A877F]',
    },
    syncing: {
      label: '同期中',
      dotClass: 'border-[1.5px] border-[#5B7B6F] border-t-transparent animate-spin bg-transparent',
      textClass: 'text-[#5B7B6F]',
    },
    synced: {
      label: '同期完了',
      dotClass: 'bg-[#5B7B6F]',
      textClass: 'text-[#5B7B6F]',
    },
    unsynced: {
      label: '未同期あり',
      dotClass: 'bg-[#C87A4B]',
      textClass: 'text-[#A66037]',
    },
  }

  const c = config[status]

  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[11.5px] transition-colors hover:bg-[#ECEAE2]/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B7B6F]/35 ${c.textClass}`}
      title={status === 'local' ? '設定からGoogle連携できます' : '同期状態を確認'}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${c.dotClass}`} aria-hidden="true" />
      <span>{c.label}</span>
    </button>
  )
}

export function Header({
  streakDays,
  syncStatus,
  activeTab,
  onSelectTab,
  onSyncBadgeClick,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-[#F7F6F2]/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[600px] items-center justify-between px-4 sm:px-5">
        {/* Masthead + minimal streak dot */}
        <div className="flex items-baseline gap-3">
          <button
            type="button"
            onClick={() => onSelectTab('home')}
            className="font-brand text-[21px] font-medium tracking-[0.06em] text-[#232220] transition-opacity hover:opacity-75 focus:outline-none"
          >
            SheetLog
          </button>

          <span
            className="inline-flex items-center gap-1.5 text-[11.5px] tabular-nums text-[#8A877F]"
            title={`連続記録 ${streakDays}日`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                streakDays > 0 ? 'bg-[#5B7B6F]' : 'bg-[#CBC8C0]'
              }`}
              aria-hidden="true"
            />
            <span>{streakDays}日</span>
          </span>
        </div>

        {/* Right: Quiet sync status */}
        <SyncBadge status={syncStatus} onClick={onSyncBadgeClick} />
      </div>

      {/* Desktop understated navigation row */}
      <nav
        aria-label="メインナビゲーション"
        className="mx-auto hidden max-w-[600px] items-center gap-5 border-b border-[#E6E3DA]/55 px-4 pb-2 sm:px-5 md:flex"
      >
        {DESKTOP_TABS.map((tab) => {
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              className={`relative pb-1 text-[13px] transition-colors focus:outline-none focus-visible:text-[#232220] ${
                isActive
                  ? 'font-medium text-[#232220]'
                  : 'text-[#8A877F] hover:text-[#232220]'
              }`}
            >
              {tab.label}
              {isActive && (
                <span className="absolute inset-x-0 -bottom-[9px] h-[1.5px] bg-[#232220]" />
              )}
            </button>
          )
        })}
      </nav>
    </header>
  )
}
