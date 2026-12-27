interface LocalModeBannerProps {
  onConnectGoogle: () => void
}

export function LocalModeBanner({ onConnectGoogle }: LocalModeBannerProps) {
  return (
    <div
      role="status"
      className="border-b border-[#D5EBDF] bg-[#F1F8F4]"
    >
      <div className="mx-auto flex w-full max-w-[600px] flex-wrap items-center justify-between gap-2 px-4 py-2 sm:flex-nowrap sm:px-5 lg:max-w-[1100px] lg:px-8">
        <div className="flex min-w-0 items-center gap-1.5 text-[12px] font-medium leading-snug text-[#14532D]">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#0A7B44"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="shrink-0"
            aria-hidden="true"
          >
            <rect x="4" y="11" width="16" height="10" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
          <span>この端末内のみに保存中（外部には送信されません）</span>
        </div>

        <button
          type="button"
          onClick={onConnectGoogle}
          className="shrink-0 rounded-lg bg-[#0F9D58] px-3 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#0A7B44] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F9D58]/45"
        >
          Googleと連携して同期
        </button>
      </div>
    </div>
  )
}
