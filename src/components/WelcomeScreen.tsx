import type { AppRoute } from '../hooks/usePathname'
import type { SyncError } from '../types/sheetlog'

interface WelcomeScreenProps {
  authNotice: string | null
  syncError: SyncError | null
  onClearAuthNotice: () => void
  onClearSyncError: () => void
  onConnectGoogle: () => void
  onStartGuest: () => void
  onNavigate: (route: AppRoute) => void
}

function SheetLogGreenMark() {
  return (
    <span
      className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[#0F9D58] text-white shadow-[0_6px_16px_rgba(15,157,88,0.28)]"
      aria-hidden="true"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3" y="4" width="18" height="16" rx="2.5" />
        <line x1="3" y1="9.5" x2="21" y2="9.5" />
        <line x1="9.5" y1="9.5" x2="9.5" y2="20" />
      </svg>
    </span>
  )
}

function GoogleGIcon() {
  return (
    <span
      className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white"
      aria-hidden="true"
    >
      <svg width="14" height="14" viewBox="0 0 24 24">
        <path
          fill="#4285F4"
          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z"
        />
        <path
          fill="#34A853"
          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
        />
        <path
          fill="#FBBC05"
          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A10.96 10.96 0 0 0 1 12c0 1.77.42 3.45 1.18 4.93l3.66-2.84Z"
        />
        <path
          fill="#EA4335"
          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
        />
      </svg>
    </span>
  )
}

export function WelcomeScreen({
  authNotice,
  syncError,
  onClearAuthNotice,
  onClearSyncError,
  onConnectGoogle,
  onStartGuest,
  onNavigate,
}: WelcomeScreenProps) {
  const go = (route: AppRoute) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault()
    onNavigate(route)
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-gradient-to-b from-[#F0FAF4] via-[#F8FAFC] to-white px-4 py-5 text-[#0F172A] sm:py-8">
      <main className="w-full max-w-[460px] rounded-[22px] border border-[#CBD5E1] bg-white px-6 py-6 shadow-[0_20px_50px_rgba(15,23,42,0.08)] sm:px-8 sm:py-7">
        {/* Notices for cancelled login / config errors */}
        {authNotice && (
          <div
            role="status"
            className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2.5 text-[12px] leading-snug text-[#475569]"
          >
            <span>{authNotice}</span>
            <button
              type="button"
              onClick={onClearAuthNotice}
              className="shrink-0 text-[#64748B] hover:text-[#0F172A]"
              aria-label="閉じる"
            >
              ✕
            </button>
          </div>
        )}

        {syncError && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-[12px] leading-snug text-[#9F1239]"
          >
            <span>{syncError.message}</span>
            <button
              type="button"
              onClick={onClearSyncError}
              className="shrink-0 text-[#BE123C] hover:text-[#881337]"
              aria-label="閉じる"
            >
              ✕
            </button>
          </div>
        )}

        {/* Header: SheetLog logo + title */}
        <div className="flex items-center justify-center gap-2.5">
          <SheetLogGreenMark />
          <span className="text-[20px] font-extrabold tracking-[-0.02em] text-[#0F172A]">
            SheetLog
          </span>
        </div>

        {/* Heading */}
        <h1 className="mt-5 text-center text-[20px] font-extrabold leading-[1.35] tracking-[-0.02em] text-[#0F172A] sm:text-[22px]">
          記録はすべて、
          <br />
          あなたのGoogleスプレッドシートへ。
        </h1>

        {/* 3 concise reassurance points */}
        <ul className="mt-5 space-y-2.5">
          <li className="flex items-start gap-3 rounded-xl bg-[#F8FAFC] px-3 py-2.5">
            <span
              className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#E8F7EF] text-[#0A7B44]"
              aria-hidden="true"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </span>
            <span className="text-[12.5px] font-medium leading-[1.5] text-[#0F172A]">
              保存先は自分のGoogleドライブのみ
              <span className="block text-[11.5px] font-normal text-[#475569]">
                開発者のサーバーには保存しません
              </span>
            </span>
          </li>

          <li className="flex items-start gap-3 rounded-xl bg-[#F8FAFC] px-3 py-2.5">
            <span
              className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#E8F7EF] text-[#0A7B44]"
              aria-hidden="true"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="4" y="11" width="16" height="10" rx="2" />
                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
              </svg>
            </span>
            <span className="text-[12.5px] font-medium leading-[1.5] text-[#0F172A]">
              専用シートだけを使う最小権限
              <span className="block text-[11.5px] font-normal text-[#475569]">
                ドライブ内の他のファイルは一切見ません
              </span>
            </span>
          </li>

          <li className="flex items-start gap-3 rounded-xl bg-[#F8FAFC] px-3 py-2.5">
            <span
              className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#E8F7EF] text-[#0A7B44]"
              aria-hidden="true"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12a9 9 0 0 1-15.3 6.4L3 16" />
                <path d="M3 12a9 9 0 0 1 15.3-6.4L21 8" />
                <path d="M21 3v5h-5" />
                <path d="M3 21v-5h5" />
              </svg>
            </span>
            <span className="text-[12.5px] font-medium leading-[1.5] text-[#0F172A]">
              PC・iPhone・Androidどこからでも自動同期
            </span>
          </li>
        </ul>

        {/* Primary CTA */}
        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            onClick={onConnectGoogle}
            className="flex h-12 w-full items-center justify-center gap-2.5 rounded-[12px] bg-[#0F9D58] px-4 text-[14.5px] font-bold text-white shadow-[0_8px_20px_rgba(15,157,88,0.28)] transition-all hover:bg-[#0A7B44] active:translate-y-[1px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F9D58]/50 focus-visible:ring-offset-2"
          >
            <GoogleGIcon />
            <span>Googleでログインして始める</span>
          </button>

          {/* Secondary guest trial action */}
          <button
            type="button"
            onClick={onStartGuest}
            className="flex h-11 w-full items-center justify-center rounded-[12px] border border-[#CBD5E1] bg-white px-4 text-[13.5px] font-semibold text-[#0F172A] transition-colors hover:border-[#94A3B8] hover:bg-[#F8FAFC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F9D58]/40 focus-visible:ring-offset-1"
          >
            ログインせずにお試しする
          </button>

          <p className="px-1 text-center text-[11.5px] leading-[1.55] text-[#64748B]">
            ※この端末のブラウザ内だけに保存され、外部には送信されません（あとからGoogle連携で引き継ぎ可能）
          </p>
        </div>

        {/* Tiny legal & top links */}
        <footer className="mt-5 flex items-center justify-center gap-4 border-t border-[#E2E8F0] pt-4 text-[11.5px] text-[#64748B]">
          <a href="/privacy" onClick={go('/privacy')} className="hover:text-[#0F9D58]">
            プライバシーポリシー
          </a>
          <a href="/terms" onClick={go('/terms')} className="hover:text-[#0F9D58]">
            利用規約
          </a>
          <a href="/" onClick={go('/')} className="hover:text-[#0F9D58]">
            トップへ戻る
          </a>
        </footer>
      </main>
    </div>
  )
}
