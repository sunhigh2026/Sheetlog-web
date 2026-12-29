import type { AppRoute } from '../hooks/usePathname'
import { useI18n } from '../i18n/I18nContext'
import type { SyncError } from '../types/sheetlog'
import { SHOW_OAUTH_UNVERIFIED_NOTICE } from '../config'
import { BrandMark } from './BrandMark'
import { LanguageToggle } from './LanguageToggle'

interface WelcomeScreenProps {
  authNotice: string | null
  syncError: SyncError | null
  onClearAuthNotice: () => void
  onClearSyncError: () => void
  onConnectGoogle: () => void
  onStartGuest: () => void
  onNavigate: (route: AppRoute) => void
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
  const { lang, t } = useI18n()
  const go = (route: AppRoute) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault()
    onNavigate(route)
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#FAF9F5] px-4 py-5 text-[#1F2421] sm:py-8">
      <main className="relative w-full max-w-[460px] rounded-[24px] border border-[#E6E2D8] bg-white px-6 py-6 shadow-[0_8px_30px_rgba(31,36,33,0.05)] sm:px-8 sm:py-7">
        <div className="mb-3 flex justify-end">
          <LanguageToggle compact />
        </div>

        {/* Notices for cancelled login / config errors */}
        {authNotice && (
          <div
            role="status"
            className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-[#E6E2D8] bg-[#FAF9F5] px-3.5 py-2.5 text-[12px] leading-snug text-[#555C57]"
          >
            <span>{authNotice}</span>
            <button
              type="button"
              onClick={onClearAuthNotice}
              className="shrink-0 text-[#8A8E88] hover:text-[#1F2421]"
              aria-label={t.common.close}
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
              aria-label={t.common.close}
            >
              ✕
            </button>
          </div>
        )}

        {/* Header: Logpia logo + serif title */}
        <div className="flex items-center justify-center gap-2.5">
          <BrandMark size={40} />
          <span className="font-serif-brand text-[26px] font-semibold tracking-tight text-[#1F2421]">
            Logpia
          </span>
        </div>

        {/* Heading */}
        <h1 className="mt-5 whitespace-pre-line text-center text-[20px] font-bold leading-[1.35] tracking-tight text-[#1F2421] sm:text-[22px]">
          {t.welcome.tagline}
        </h1>

        {/* 3 concise reassurance points */}
        <ul className="mt-5 space-y-2.5">
          <li className="flex items-start gap-3 rounded-xl border border-[#EAE5DA] bg-[#FAF9F5] px-3.5 py-3">
            <span
              className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#CFE0D5] bg-[#EAF4EE] text-[#1D6F42]"
              aria-hidden="true"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </span>
            <span className="text-[12.5px] font-bold leading-[1.5] text-[#1F2421]">
              {lang === 'en' ? 'Saved only to your Google Drive' : '保存先は自分のGoogleドライブのみ'}
              <span className="block text-[11.5px] font-normal text-[#555C57]">
                {lang === 'en' ? 'Nothing is stored on our servers' : '開発者のサーバーには保存しません'}
              </span>
            </span>
          </li>

          <li className="flex items-start gap-3 rounded-xl border border-[#EAE5DA] bg-[#FAF9F5] px-3.5 py-3">
            <span
              className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#CFE0D5] bg-[#EAF4EE] text-[#1D6F42]"
              aria-hidden="true"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="4" y="11" width="16" height="10" rx="2" />
                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
              </svg>
            </span>
            <span className="text-[12.5px] font-bold leading-[1.5] text-[#1F2421]">
              {lang === 'en' ? 'Minimal Drive permission' : '専用シートだけを使う最小権限'}
              <span className="block text-[11.5px] font-normal text-[#555C57]">
                {lang === 'en' ? 'Other files in your Drive stay invisible' : 'ドライブ内の他のファイルは一切見ません'}
              </span>
            </span>
          </li>

          <li className="flex items-start gap-3 rounded-xl border border-[#EAE5DA] bg-[#FAF9F5] px-3.5 py-3">
            <span
              className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#CFE0D5] bg-[#EAF4EE] text-[#1D6F42]"
              aria-hidden="true"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12a9 9 0 0 1-15.3 6.4L3 16" />
                <path d="M3 12a9 9 0 0 1 15.3-6.4L21 8" />
                <path d="M21 3v5h-5" />
                <path d="M3 21v-5h5" />
              </svg>
            </span>
            <span className="self-center text-[12.5px] font-bold leading-[1.5] text-[#1F2421]">
              {lang === 'en'
                ? 'Auto-syncs across desktop, iPhone & Android'
                : 'PC・iPhone・Androidどこからでも自動同期'}
            </span>
          </li>
        </ul>

        {/* Primary CTA */}
        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            onClick={onConnectGoogle}
            className="flex h-12 w-full items-center justify-center gap-2.5 rounded-[12px] bg-[#1D6F42] px-4 text-[14.5px] font-semibold text-white shadow-sm transition-colors hover:bg-[#165934] active:translate-y-[1px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D6F42]/50 focus-visible:ring-offset-2"
          >
            <GoogleGIcon />
            <span>{t.welcome.googleCta}</span>
          </button>

          <p className="px-1 text-center text-[11.5px] leading-[1.55] text-[#555C57]">
            {t.welcome.privacyNote}
          </p>

          {SHOW_OAUTH_UNVERIFIED_NOTICE && (
            <details className="rounded-xl border border-[#EAE5DA] bg-[#FAF9F5] px-3 py-2 text-[11.5px] leading-[1.6] text-[#555C57]">
              <summary className="cursor-pointer select-none font-medium text-[#1F2421]">
                {t.welcome.oauthNoticeTitle}
              </summary>
              <div className="mt-2 space-y-1.5 border-t border-[#EAE5DA] pt-2">
                <p>{t.welcome.oauthNoticeReason}</p>
                <ol className="list-decimal space-y-0.5 pl-4">
                  {t.welcome.oauthNoticeSteps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </div>
            </details>
          )}

          {/* Secondary guest trial action */}
          <button
            type="button"
            onClick={onStartGuest}
            className="flex h-11 w-full items-center justify-center rounded-[12px] border border-[#DDD7C9] bg-white px-4 text-[13.5px] font-medium text-[#1F2421] transition-colors hover:bg-[#F2EFE9] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D6F42]/40 focus-visible:ring-offset-1"
          >
            {t.welcome.trialCta}
          </button>

          <p className="px-1 text-center text-[11.5px] leading-[1.55] text-[#555C57]">
            {t.welcome.trialNote}
          </p>
        </div>

        {/* Tiny legal & top links */}
        <footer className="mt-5 flex items-center justify-center gap-5 border-t border-[#EAE5DA] pt-4 text-[11.5px] text-[#8A8E88]">
          <a href="/privacy" onClick={go('/privacy')} className="hover:text-[#1F2421]">
            {t.welcome.privacyLink}
          </a>
          <a href="/terms" onClick={go('/terms')} className="hover:text-[#1F2421]">
            {t.welcome.termsLink}
          </a>
          <a href="/" onClick={go('/')} className="hover:text-[#1F2421]">
            {t.welcome.backToLp}
          </a>
        </footer>
      </main>
    </div>
  )
}
