import { useEffect, useState } from 'react'
import type { PwaInstallState } from '../hooks/usePwaInstall'
import { useI18n } from '../i18n/I18nContext'

function useEscapeClose(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [open, onClose])
}

export function IosInstallModal({
  open,
  isIosSafari = true,
  onClose,
}: {
  open: boolean
  isIosSafari?: boolean
  onClose: () => void
}) {
  const { lang, t } = useI18n()
  useEscapeClose(open, onClose)
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center overflow-y-auto bg-[#1F2421]/30 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.pwa.iosTitle}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="w-full max-w-[420px] rounded-t-[24px] rounded-b-none border border-[#E6E2D8] bg-white p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-xl popover-enter sm:my-auto sm:rounded-[20px] sm:pb-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[15.5px] font-bold text-[#1F2421]">
            {lang === 'en' ? 'Add to Home Screen (iPhone / iPad)' : 'ホーム画面に追加（iPhone / iPad）'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="rounded-lg p-1 text-[#8A8E88] transition-colors hover:bg-[#FAF9F5] hover:text-[#1F2421]"
          >
            ✕
          </button>
        </div>

        {!isIosSafari && (
          <div className="mt-3 rounded-xl border border-[#D8E4DC] bg-[#F3F7F4] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#1F2421]">
            {t.pwa.iosNonSafariNote}
          </div>
        )}

        <ol className="mt-4 space-y-3 text-[13.5px] leading-relaxed text-[#555C57]">
          <li className="flex items-start gap-3 rounded-xl border border-[#EAE5DA] bg-[#FAF9F5] p-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EAF4EE] text-[12px] font-bold text-[#1D6F42]">
              1
            </span>
            <span className="flex flex-wrap items-center gap-1.5 text-[#1F2421]">
              <span>{t.pwa.iosStep1}</span>
              <span
                className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[#E6E2D8] bg-white text-[#1D6F42]"
                aria-hidden="true"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 3v12" />
                  <path d="m7.5 7.5 4.5-4.5 4.5 4.5" />
                  <path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
                </svg>
              </span>
            </span>
          </li>

          <li className="flex items-start gap-3 rounded-xl border border-[#EAE5DA] bg-[#FAF9F5] p-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EAF4EE] text-[12px] font-bold text-[#1D6F42]">
              2
            </span>
            <span className="flex flex-wrap items-center gap-1.5 text-[#1F2421]">
              <span>{t.pwa.iosStep2}</span>
              <span
                className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[#E6E2D8] bg-white text-[#1D6F42]"
                aria-hidden="true"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="4" y="4" width="16" height="16" rx="3" />
                  <path d="M12 8v8" />
                  <path d="M8 12h8" />
                </svg>
              </span>
            </span>
          </li>
        </ol>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 h-10 w-full rounded-[10px] bg-[#1D6F42] text-[13px] font-semibold text-white transition-colors hover:bg-[#165934]"
        >
          {t.pwa.gotIt}
        </button>
      </div>
    </div>
  )
}

export function BrowserInstallHelpModal({
  open,
  isDesktop,
  onClose,
}: {
  open: boolean
  isDesktop: boolean
  onClose: () => void
}) {
  const { lang, t } = useI18n()
  useEscapeClose(open, onClose)
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center overflow-y-auto bg-[#1F2421]/30 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.pwa.browserTitle}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="w-full max-w-[400px] rounded-t-[24px] rounded-b-none border border-[#E6E2D8] bg-white p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-xl popover-enter sm:my-auto sm:rounded-[20px] sm:pb-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[15.5px] font-bold text-[#1F2421]">{t.pwa.browserTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="rounded-lg p-1 text-[#8A8E88] transition-colors hover:bg-[#FAF9F5] hover:text-[#1F2421]"
          >
            ✕
          </button>
        </div>

        <p className="mt-3 text-[13.5px] leading-relaxed text-[#555C57]">
          {t.pwa.browserBody}
        </p>
        {isDesktop && (
          <p className="mt-2 text-[12px] text-[#8A8E88]">
            {lang === 'en'
              ? 'Tip: right-click the tab and pin it for instant access.'
              : 'タブを右クリックして「固定」しておく使い方もおすすめです。'}
          </p>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-5 h-10 w-full rounded-[10px] bg-[#1D6F42] text-[13px] font-semibold text-white transition-colors hover:bg-[#165934]"
        >
          {t.common.close}
        </button>
      </div>
    </div>
  )
}

function useInstallButtonAction(pwa: PwaInstallState) {
  const [iosOpen, setIosOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)

  const handleClick = async () => {
    if (pwa.canPromptInstall) {
      const outcome = await pwa.triggerInstall()
      if (outcome !== 'unavailable') return
    }
    if (pwa.isIos) {
      setIosOpen(true)
      return
    }
    setHelpOpen(true)
  }

  return {
    iosOpen,
    helpOpen,
    closeIos: () => setIosOpen(false),
    closeHelp: () => setHelpOpen(false),
    handleClick,
  }
}

interface FirstRecordBannerProps {
  pwa: PwaInstallState
  onConnectGoogle: () => void
  onDismiss: () => void
}

export function FirstRecordBanner({
  pwa,
  onConnectGoogle,
  onDismiss,
}: FirstRecordBannerProps) {
  const { t } = useI18n()
  const action = useInstallButtonAction(pwa)

  return (
    <>
      <div className="rounded-[16px] border border-[#E6E2D8] bg-white px-4 py-3.5 text-[12.5px] leading-relaxed text-[#555C57] shadow-[0_2px_10px_rgba(31,36,33,0.03)] popover-enter">
        <div className="flex items-start justify-between gap-2">
          <p className="font-bold text-[#1F2421]">{t.banners.firstRecordTitle}</p>
          <button
            type="button"
            onClick={onDismiss}
            aria-label={t.banners.dismiss}
            className="-mt-0.5 -mr-1 rounded p-1 text-[#8A8E88] hover:bg-[#FAF9F5] hover:text-[#1F2421]"
          >
            ✕
          </button>
        </div>
        <p className="mt-1 text-[12px] text-[#555C57]">{t.banners.firstRecordBody}</p>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onConnectGoogle}
            className="h-8 rounded-lg bg-[#1D6F42] px-3 text-[12px] font-medium text-white transition-colors hover:bg-[#165934]"
          >
            {t.banners.guestCta}
          </button>

          {!pwa.isStandalone && (
            <button
              type="button"
              onClick={() => void action.handleClick()}
              className="h-8 rounded-lg border border-[#DDD7C9] bg-white px-3 text-[12px] font-medium text-[#1F2421] transition-colors hover:bg-[#FAF9F5]"
            >
              {t.banners.pwaAddBtn}
            </button>
          )}
        </div>
      </div>

      <IosInstallModal
        open={action.iosOpen}
        isIosSafari={pwa.isIosSafari}
        onClose={action.closeIos}
      />
      <BrowserInstallHelpModal
        open={action.helpOpen}
        isDesktop={pwa.isDesktop}
        onClose={action.closeHelp}
      />
    </>
  )
}

export function PwaSettingsCard({ pwa }: { pwa: PwaInstallState }) {
  const { lang, t } = useI18n()
  const action = useInstallButtonAction(pwa)

  // Hide completely when already running as installed standalone PWA
  if (pwa.isStandalone) return null

  return (
    <>
      <section className="rounded-[16px] border border-[#E6E2D8] bg-white px-5 py-5">
        <h2 className="text-[13.5px] font-semibold text-[#1F2421]">
          {t.settings.pwaTitle}
        </h2>
        <p className="mt-1.5 text-[13px] leading-[1.7] text-[#555C57]">
          {t.settings.pwaDesc}
        </p>

        <div className="mt-3.5 space-y-2.5">
          <button
            type="button"
            onClick={() => void action.handleClick()}
            className="inline-flex h-10 items-center justify-center rounded-[10px] bg-[#1D6F42] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#165934]"
          >
            {t.settings.pwaButton}
          </button>

          {pwa.isDesktop && (
            <p className="text-[12px] text-[#8A8E88]">
              {lang === 'en'
                ? 'On desktop, you can also right-click the tab and pin it.'
                : 'PCブラウザでは、タブを右クリックして「固定」しておく使い方もおすすめです。'}
            </p>
          )}
        </div>
      </section>

      <IosInstallModal
        open={action.iosOpen}
        isIosSafari={pwa.isIosSafari}
        onClose={action.closeIos}
      />
      <BrowserInstallHelpModal
        open={action.helpOpen}
        isDesktop={pwa.isDesktop}
        onClose={action.closeHelp}
      />
    </>
  )
}
