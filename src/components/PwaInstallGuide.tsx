import { useEffect, useState } from 'react'
import type { PwaInstallState } from '../hooks/usePwaInstall'

export function IosInstallModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center overflow-y-auto bg-[#232220]/30 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="ホーム画面に追加する手順"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="paper-card popover-enter w-full max-w-[420px] rounded-t-[24px] rounded-b-none p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-xl sm:my-auto sm:rounded-[18px] sm:pb-5">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-medium text-[#232220]">
            ホーム画面に追加（iPhone / iPad）
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="閉じる"
            className="rounded-lg p-1 text-[#A5A29A] hover:bg-[#F4F2EC] hover:text-[#232220]"
          >
            ✕
          </button>
        </div>

        <ol className="mt-4 space-y-3 text-[13.5px] leading-relaxed text-[#5B5852]">
          <li className="flex items-start gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EEF3F1] text-[12px] font-medium text-[#5B7B6F]">
              1
            </span>
            <span className="flex flex-wrap items-center gap-1">
              画面下の共有ボタン
              <span className="inline-flex items-center rounded border border-[#E6E3DA] bg-[#FAF9F5] px-1.5 py-0.5 text-[#232220]" aria-label="共有アイコン">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 3v12" />
                  <path d="m7.5 7.5 4.5-4.5 4.5 4.5" />
                  <path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
                </svg>
              </span>
              をタップ
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EEF3F1] text-[12px] font-medium text-[#5B7B6F]">
              2
            </span>
            <span>「ホーム画面に追加」を選択</span>
          </li>
          <li className="flex items-start gap-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EEF3F1] text-[12px] font-medium text-[#5B7B6F]">
              3
            </span>
            <span>次からはアイコン1タップで書く画面がすぐ開きます</span>
          </li>
        </ol>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 h-10 w-full rounded-[10px] bg-[#232220] text-[13px] font-medium text-white transition-colors hover:bg-[#353431]"
        >
          わかりました
        </button>
      </div>
    </div>
  )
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
  const [iosOpen, setIosOpen] = useState(false)

  return (
    <>
      <div className="paper-card popover-enter px-4 py-3.5 text-[12.5px] leading-relaxed text-[#5B5852]">
        <div className="flex items-start justify-between gap-2">
          <p className="font-medium text-[#232220]">
            最初の記録を保存しました
          </p>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="案内を閉じる"
            className="-mt-0.5 -mr-1 rounded p-1 text-[#A5A29A] hover:bg-[#F4F2EC] hover:text-[#232220]"
          >
            ✕
          </button>
        </div>
        <p className="mt-1 text-[12px] text-[#78756E]">
          Google連携で自分のスプレッドシートへ自動保存したり、ホーム画面に追加して1タップで開けます。
        </p>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onConnectGoogle}
            className="h-8 rounded-lg bg-[#232220] px-3 text-[12px] font-medium text-white transition-colors hover:bg-[#353431]"
          >
            Google連携する
          </button>

          {!pwa.isStandalone && pwa.canPromptInstall && (
            <button
              type="button"
              onClick={() => void pwa.triggerInstall()}
              className="h-8 rounded-lg border border-[#E6E3DA] bg-white px-3 text-[12px] text-[#232220] transition-colors hover:bg-[#FAF9F5]"
            >
              ホーム画面に追加
            </button>
          )}

          {!pwa.isStandalone && !pwa.canPromptInstall && pwa.isIosSafari && (
            <button
              type="button"
              onClick={() => setIosOpen(true)}
              className="h-8 rounded-lg border border-[#E6E3DA] bg-white px-3 text-[12px] text-[#232220] transition-colors hover:bg-[#FAF9F5]"
            >
              ホーム画面に追加方法
            </button>
          )}
        </div>
      </div>

      <IosInstallModal open={iosOpen} onClose={() => setIosOpen(false)} />
    </>
  )
}

export function PwaSettingsCard({ pwa }: { pwa: PwaInstallState }) {
  const [iosOpen, setIosOpen] = useState(false)

  // Hide completely when already running as installed standalone PWA
  if (pwa.isStandalone) return null

  return (
    <>
      <section className="paper-card px-5 py-5">
        <h2 className="text-[13px] font-medium text-[#232220]">ホーム画面に追加</h2>
        <p className="mt-1.5 text-[13px] leading-[1.7] text-[#78756E]">
          ホーム画面やアプリ一覧に追加すると、ブラウザの枠なしで1タップ起動できます。アイコンからは書く画面が直接開きます。
        </p>

        <div className="mt-3.5 space-y-2.5">
          {pwa.canPromptInstall && (
            <button
              type="button"
              onClick={() => void pwa.triggerInstall()}
              className="inline-flex h-10 items-center justify-center rounded-[10px] bg-[#232220] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#353431]"
            >
              ホーム画面に追加（アプリ化）
            </button>
          )}

          {pwa.isIosSafari && (
            <button
              type="button"
              onClick={() => setIosOpen(true)}
              className="inline-flex h-10 items-center justify-center rounded-[10px] border border-[#D8D4CA] bg-white px-4 text-[13px] font-medium text-[#232220] transition-colors hover:bg-[#FAF9F5]"
            >
              iPhone / iPad の追加手順を見る
            </button>
          )}

          {!pwa.canPromptInstall && !pwa.isIosSafari && (
            <p className="text-[12px] text-[#8A877F]">
              ブラウザメニューの「ホーム画面に追加」または「アプリをインストール」から追加できます。
            </p>
          )}

          {pwa.isDesktop && (
            <p className="text-[12px] text-[#8A877F]">
              PCブラウザでは、タブを右クリックして「固定」しておく使い方もおすすめです。
            </p>
          )}
        </div>
      </section>

      <IosInstallModal open={iosOpen} onClose={() => setIosOpen(false)} />
    </>
  )
}
