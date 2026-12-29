import { useI18n } from '../i18n/I18nContext'

interface LocalModeBannerProps {
  onConnectGoogle: () => void
}

export function LocalModeBanner({ onConnectGoogle }: LocalModeBannerProps) {
  const { t } = useI18n()
  return (
    <div
      role="status"
      className="border-b border-[#D8E4DC] bg-[#F3F7F4]"
    >
      <div className="mx-auto flex w-full max-w-[600px] flex-wrap items-center justify-between gap-2 px-4 py-2 sm:flex-nowrap sm:px-5 lg:max-w-[1100px] lg:px-8">
        <div className="flex min-w-0 items-center gap-1.5 text-[12px] font-medium leading-snug text-[#1F2421]">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#1D6F42"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="shrink-0"
            aria-hidden="true"
          >
            <rect x="4" y="11" width="16" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
          <span>{t.banners.guestMessage}</span>
        </div>

        <button
          type="button"
          onClick={onConnectGoogle}
          className="shrink-0 rounded-lg bg-[#1D6F42] px-3.5 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#165934] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D6F42]/45"
        >
          {t.banners.guestCta}
        </button>
      </div>
    </div>
  )
}
