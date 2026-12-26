import { useState } from 'react'
import type { AuthUser, DriveCacheIds, SyncError } from '../types/sheetlog'

interface SettingsViewProps {
  user: AuthUser | null
  driveIds: DriveCacheIds
  lastSyncedAt: string | null
  isSyncing: boolean
  syncError: SyncError | null
  diaryCount: number
  todoCount: number
  onConnectGoogle: () => void
  onDisconnectGoogle: () => Promise<void>
  onSyncNow: () => Promise<void>
  onClearError: () => void
}

function formatSyncTimestamp(iso: string | null): string {
  if (!iso) return '未同期'
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return '未同期'
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${dt.getFullYear()}/${pad(dt.getMonth() + 1)}/${pad(dt.getDate())} ${pad(dt.getHours())}:${pad(dt.getMinutes())}`
}

function GoogleMarkIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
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
  )
}

function FolderLineIcon() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0 text-[#78756E]"
      aria-hidden="true"
    >
      <path d="M3.5 7.5A2 2 0 0 1 5.5 5.5h4.2l1.8 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-10Z" />
    </svg>
  )
}

function SheetLineIcon() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0 text-[#78756E]"
      aria-hidden="true"
    >
      <path d="M6.5 3.5h8l4 4v13a1.5 1.5 0 0 1-1.5 1.5h-10.5A1.5 1.5 0 0 1 5 20.5V5A1.5 1.5 0 0 1 6.5 3.5Z" />
      <path d="M14.5 3.5v4h4" />
      <path d="M8.5 12h7M8.5 15.5h7M11.5 12v5.5" />
    </svg>
  )
}

export function SettingsView({
  user,
  driveIds,
  lastSyncedAt,
  isSyncing,
  syncError,
  diaryCount,
  todoCount,
  onConnectGoogle,
  onDisconnectGoogle,
  onSyncNow,
  onClearError,
}: SettingsViewProps) {
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)

  const handleDisconnect = async () => {
    setDisconnecting(true)
    try {
      await onDisconnectGoogle()
      setConfirmDisconnect(false)
    } finally {
      setDisconnecting(false)
    }
  }

  const diaryYearEntries = Object.entries(driveIds.diaryFiles).sort((a, b) =>
    b[0].localeCompare(a[0]),
  )

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <h1 className="px-1 text-[16px] font-medium tracking-[0.03em] text-[#232220]">設定</h1>

      {/* Quiet error guidance */}
      {syncError && (
        <div
          role="alert"
          className="rounded-[16px] border border-[#ECD7C9] bg-[#FDF6F0] px-5 py-4 text-[13px] leading-relaxed text-[#8E5332]"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-medium text-[#7B4526]">
                {syncError.kind === 'offline' && 'オフライン状態です'}
                {syncError.kind === 'quota' && 'Googleドライブの空き容量が不足しています'}
                {syncError.kind === 'auth_expired' && 'Googleアカウントの再確認が必要です'}
                {syncError.kind === 'permission' && '権限の再確認が必要です'}
                {syncError.kind === 'auth_unavailable' && '連携設定の準備が必要です'}
                {syncError.kind === 'network' && '一時的に通信できませんでした'}
              </p>
              <p className="mt-1 text-[12.5px]">{syncError.message}</p>
            </div>
            <button
              type="button"
              onClick={onClearError}
              className="shrink-0 text-[12px] text-[#A67456] hover:text-[#7B4526]"
              aria-label="閉じる"
            >
              ✕
            </button>
          </div>
          {syncError.kind === 'auth_expired' && (
            <button
              type="button"
              onClick={onConnectGoogle}
              className="mt-3 rounded-[10px] bg-[#232220] px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-[#363532]"
            >
              Googleアカウントを再連携する
            </button>
          )}
        </div>
      )}

      {/* Google Account Connection */}
      <section className="paper-card px-5 py-5">
        <h2 className="text-[13px] font-medium text-[#232220]">Googleアカウント連携</h2>

        {user ? (
          <div className="mt-3.5 space-y-4">
            <div className="flex items-center gap-3 border-b border-[#F0EEE7] pb-3.5">
              {user.picture ? (
                <img
                  src={user.picture}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 rounded-full border border-[#E6E3DA] object-cover"
                />
              ) : (
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EEF3F1] text-[13px] font-medium text-[#5B7B6F]">
                  {(user.name || user.email || 'G').slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                {user.name && (
                  <p className="truncate text-[14px] font-medium text-[#232220]">{user.name}</p>
                )}
                <p className="truncate text-[12px] text-[#8A877F]">{user.email || '連携済み'}</p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#5B7B6F]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#5B7B6F]" aria-hidden="true" />
                連携中
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#8A877F]">
              <span>最終同期：{formatSyncTimestamp(lastSyncedAt)}</span>
              <span className="tabular-nums">
                日記 {diaryCount}件 ・ ToDo {todoCount}件
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
              <button
                type="button"
                onClick={() => void onSyncNow()}
                disabled={isSyncing}
                className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-[#232220] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#353431] disabled:bg-[#C9C6BE]"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={isSyncing ? 'animate-spin' : ''}
                  aria-hidden="true"
                >
                  <path d="M21 12a9 9 0 0 1-15.3 6.4L3 16" />
                  <path d="M3 12a9 9 0 0 1 15.3-6.4L21 8" />
                  <path d="M21 3v5h-5" />
                  <path d="M3 21v-5h5" />
                </svg>
                <span>{isSyncing ? '同期中…' : '今すぐ再読み込み'}</span>
              </button>

              {!confirmDisconnect ? (
                <button
                  type="button"
                  onClick={() => setConfirmDisconnect(true)}
                  className="h-10 rounded-[10px] border border-[#E6E3DA] bg-white px-4 text-[13px] text-[#78756E] transition-colors hover:border-[#D9CFC8] hover:text-[#B26045]"
                >
                  連携を解除
                </button>
              ) : (
                <div className="flex w-full items-center justify-between gap-2 rounded-[10px] border border-[#ECD7C9] bg-[#FDF6F0] px-3.5 py-2.5 text-[12px] text-[#8E5332]">
                  <span>解除するとこの端末内のキャッシュが消去されます</span>
                  <div className="flex shrink-0 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmDisconnect(false)}
                      className="rounded-md px-2.5 py-1 text-[#78756E] hover:bg-white/80"
                    >
                      中止
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDisconnect()}
                      disabled={disconnecting}
                      className="rounded-md bg-[#B26045] px-2.5 py-1 font-medium text-white hover:bg-[#9C5138]"
                    >
                      {disconnecting ? '解除中…' : '解除する'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-2.5 space-y-4">
            <p className="text-[13.5px] leading-[1.75] text-[#78756E]">
              現在は端末内のみで記録を保存しています。Googleアカウントを連携すると、ご自身のGoogleドライブへ自動保存され、スマートフォンやPCから同じ記録を開けます。
            </p>
            <p className="border-t border-[#F0EEE7] pt-3 text-[12px] leading-[1.7] text-[#8A877F]">
              本文は開発者のサーバーを経由せず、ブラウザから直接Googleドライブへ保存されます。SheetLogが作成したファイル以外へはアクセスしません。
            </p>
            <button
              type="button"
              onClick={onConnectGoogle}
              className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-[12px] border border-[#D8D4CA] bg-white px-4 text-[13.5px] font-medium text-[#232220] transition-colors hover:border-[#C5C1B6] hover:bg-[#FAF9F5] sm:w-auto sm:px-5"
            >
              <GoogleMarkIcon />
              <span>Googleアカウントで連携する</span>
            </button>
          </div>
        )}
      </section>

      {/* Storage Folder Guide (monochrome 1.5px line icons, calm user-friendly copy) */}
      <section className="paper-card px-5 py-5">
        <h2 className="text-[13px] font-medium text-[#232220]">保存先について</h2>
        <p className="mt-1.5 text-[13px] leading-[1.7] text-[#78756E]">
          Googleドライブの「SheetLog」フォルダに自動保存されます。Android版 SheetLog をお使いの方も、そのまま同じ記録を共有できます。
        </p>

        <div className="mt-4 divide-y divide-[#F0EEE7] border-t border-[#F0EEE7]">
          <div className="flex items-center justify-between gap-3 py-3">
            <div className="flex items-center gap-3">
              <FolderLineIcon />
              <div>
                <p className="text-[13px] font-medium text-[#232220]">SheetLog</p>
                <p className="text-[11.5px] text-[#8A877F]">マイドライブ直下の専用フォルダ</p>
              </div>
            </div>
            {driveIds.folderId && (
              <a
                href={`https://drive.google.com/drive/folders/${driveIds.folderId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 text-[12px] text-[#5B7B6F] hover:underline"
              >
                開く ↗
              </a>
            )}
          </div>

          <div className="flex items-start justify-between gap-3 py-3">
            <div className="flex items-start gap-3">
              <div className="mt-0.5">
                <SheetLineIcon />
              </div>
              <div>
                <p className="text-[13px] font-medium text-[#232220]">SheetLog YYYY</p>
                <p className="text-[11.5px] text-[#8A877F]">
                  年ごとに自動作成される日記スプレッドシート
                </p>
                {diaryYearEntries.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {diaryYearEntries.map(([year, id]) => (
                      <a
                        key={year}
                        href={`https://docs.google.com/spreadsheets/d/${id}/edit`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11.5px] text-[#5B7B6F] hover:underline"
                      >
                        SheetLog {year} ↗
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-3">
            <div className="flex items-center gap-3">
              <SheetLineIcon />
              <div>
                <p className="text-[13px] font-medium text-[#232220]">SheetLog ToDo</p>
                <p className="text-[11.5px] text-[#8A877F]">
                  ToDoをまとめて管理するスプレッドシート
                </p>
              </div>
            </div>
            {driveIds.todoFileId && (
              <a
                href={`https://docs.google.com/spreadsheets/d/${driveIds.todoFileId}/edit`}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 text-[12px] text-[#5B7B6F] hover:underline"
              >
                開く ↗
              </a>
            )}
          </div>
        </div>
      </section>

      {/* Quiet Tips */}
      <section className="paper-card px-5 py-5">
        <h2 className="text-[13px] font-medium text-[#232220]">使い方のヒント</h2>
        <ul className="mt-2.5 space-y-2 text-[12.5px] leading-[1.7] text-[#78756E]">
          <li>
            PCでは入力欄で{' '}
            <kbd className="rounded border border-[#E6E3DA] bg-[#FAF9F5] px-1.5 py-0.5 font-sans text-[11px] text-[#232220]">
              Ctrl
            </kbd>{' '}
            /{' '}
            <kbd className="rounded border border-[#E6E3DA] bg-[#FAF9F5] px-1.5 py-0.5 font-sans text-[11px] text-[#232220]">
              Cmd
            </kbd>{' '}
            +{' '}
            <kbd className="rounded border border-[#E6E3DA] bg-[#FAF9F5] px-1.5 py-0.5 font-sans text-[11px] text-[#232220]">
              Enter
            </kbd>{' '}
            を押すとそのまま記録できます。
          </li>
          <li>ToDoにチェックを入れた直後は、もう一度タップすると取り消せます。</li>
          <li>スマートフォンのブラウザメニューから「ホーム画面に追加」すると、アプリのように開けます。</li>
        </ul>
      </section>
    </div>
  )
}
