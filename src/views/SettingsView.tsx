import { useState } from 'react'
import { LanguageToggle } from '../components/LanguageToggle'
import { PwaSettingsCard } from '../components/PwaInstallGuide'
import { TagManagerCard } from '../components/TagManagerCard'
import type { AppRoute } from '../hooks/usePathname'
import type { PwaInstallState } from '../hooks/usePwaInstall'
import { useI18n } from '../i18n/I18nContext'
import type { AuthUser, SyncError } from '../types/sheetlog'

interface SettingsViewProps {
  user: AuthUser | null
  spreadsheetUrl: string | null
  folderUrl: string | null
  lastSyncedAt: string | null
  isSyncing: boolean
  pendingCount: number
  syncError: SyncError | null
  diaryCount: number
  todoCount: number
  allTags: string[]
  topTags: string[]
  tagUsageCounts: Record<string, number>
  pwa: PwaInstallState
  onAddTag: (tag: string) => boolean
  onRenameTag: (oldTag: string, newTag: string) => boolean
  onReorderTags: (nextOrder: string[]) => void
  onDeleteTag: (tag: string) => void
  onConnectGoogle: () => void
  onDisconnectGoogle: () => Promise<void>
  onSyncNow: (year?: number) => Promise<boolean>
  onClearError: () => void
  onNavigate: (route: AppRoute) => void
  hasUnreadChangelog?: boolean
  onOpenChangelog: () => void
}

function formatSyncTimestamp(iso: string | null, lang: 'ja' | 'en'): string {
  if (!iso) return lang === 'en' ? 'Never' : '未同期'
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return lang === 'en' ? 'Never' : '未同期'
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

function SheetLineIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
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
  spreadsheetUrl,
  folderUrl,
  lastSyncedAt,
  isSyncing,
  pendingCount,
  syncError,
  diaryCount,
  todoCount,
  allTags,
  topTags,
  tagUsageCounts,
  pwa,
  onAddTag,
  onRenameTag,
  onReorderTags,
  onDeleteTag,
  onConnectGoogle,
  onDisconnectGoogle,
  onSyncNow,
  onClearError,
  onNavigate,
  hasUnreadChangelog = false,
  onOpenChangelog,
}: SettingsViewProps) {
  const { lang, t } = useI18n()
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)
  const [syncingBeforeLogout, setSyncingBeforeLogout] = useState(false)

  const handleDisconnect = async () => {
    setDisconnecting(true)
    try {
      await onDisconnectGoogle()
      setConfirmDisconnect(false)
    } finally {
      setDisconnecting(false)
    }
  }

  const handleSyncAndDisconnect = async () => {
    setSyncingBeforeLogout(true)
    try {
      const ok = await onSyncNow()
      if (!ok) return
      setDisconnecting(true)
      await onDisconnectGoogle()
      setConfirmDisconnect(false)
    } finally {
      setSyncingBeforeLogout(false)
      setDisconnecting(false)
    }
  }

  const errorHeading = syncError
    ? lang === 'en'
      ? {
          offline: 'You’re offline',
          quota: 'Google Drive storage is full',
          auth_expired: 'Please sign in to Google again',
          permission: 'Permission check needed',
          auth_unavailable: 'Connection setup required',
          network: 'Connection interrupted',
          schema_mismatch: 'Sheet column headers changed',
        }[syncError.kind]
      : {
          offline: 'オフライン状態です',
          quota: 'Googleドライブの空き容量が不足しています',
          auth_expired: 'Googleアカウントの再確認が必要です',
          permission: '権限の再確認が必要です',
          auth_unavailable: '連携設定の準備が必要です',
          network: '一時的に通信できませんでした',
          schema_mismatch: 'スプレッドシートの列構成が変更されています',
        }[syncError.kind]
    : ''

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <h1 className="px-1 text-[16px] font-medium tracking-[0.03em] text-[#232220]">
        {t.settings.title}
      </h1>

      {/* Language selector card */}
      <section className="paper-card px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[13px] font-medium text-[#232220]">
            {t.settings.languageTitle}
          </h2>
          <p className="mt-0.5 text-[12px] text-[#8A877F]">{t.settings.languageDesc}</p>
        </div>
        <LanguageToggle />
      </section>

      {/* Quiet error guidance */}
      {syncError && (
        <div
          role="alert"
          className="rounded-[16px] border border-[#ECD7C9] bg-[#FDF6F0] px-5 py-4 text-[13px] leading-relaxed text-[#8E5332]"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-medium text-[#7B4526]">{errorHeading}</p>
              <p className="mt-1 text-[12.5px]">
                {syncError.kind === 'schema_mismatch'
                  ? t.syncErrors.schemaMismatch(syncError.fileName)
                  : syncError.kind === 'offline'
                    ? t.syncErrors.offline
                    : syncError.kind === 'auth_expired'
                      ? t.syncErrors.authExpired
                      : syncError.kind === 'quota'
                        ? t.syncErrors.quota
                        : syncError.kind === 'permission'
                          ? t.syncErrors.permission
                          : syncError.message}
              </p>
            </div>
            <button
              type="button"
              onClick={onClearError}
              className="shrink-0 text-[12px] text-[#A67456] hover:text-[#7B4526]"
              aria-label={t.common.close}
            >
              ✕
            </button>
          </div>
          {syncError.kind === 'auth_expired' && (
            <button
              type="button"
              onClick={onConnectGoogle}
              className="mt-3 rounded-[10px] bg-[#232220] px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-[#353431]"
            >
              {t.settings.connectGoogle}
            </button>
          )}
          {syncError.kind === 'schema_mismatch' && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {(syncError.spreadsheetUrl || spreadsheetUrl) && (
                <a
                  href={syncError.spreadsheetUrl || spreadsheetUrl || '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-[10px] bg-[#232220] px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-[#353431]"
                >
                  <SheetLineIcon />
                  <span>{lang === 'en' ? 'Open Spreadsheet ↗' : 'スプレッドシートを開く ↗'}</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => void onSyncNow(syncError.year)}
                disabled={isSyncing}
                className="rounded-[10px] border border-[#D8C2B3] bg-white px-3 py-1.5 text-[12px] font-medium text-[#7B4526] hover:bg-[#FAF5F1] disabled:opacity-60"
              >
                {isSyncing
                  ? lang === 'en'
                    ? 'Checking…'
                    : '確認中…'
                  : lang === 'en'
                    ? 'Re-check & sync'
                    : '再確認して同期'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Google Account & Sync Card */}
      <section className="paper-card px-5 py-5">
        <h2 className="text-[13px] font-medium text-[#232220]">{t.settings.googleCardTitle}</h2>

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
                <p className="truncate text-[12px] text-[#8A877F]">
                  {user.email || (lang === 'en' ? 'Connected' : '連携済み')}
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#5B7B6F]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#5B7B6F]" aria-hidden="true" />
                {lang === 'en' ? 'Connected' : '連携中'}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#8A877F]">
              <span>
                {lang === 'en' ? 'Last synced: ' : '最終同期：'}
                {formatSyncTimestamp(lastSyncedAt, lang)}
              </span>
              <span className="tabular-nums">
                {lang === 'en'
                  ? `Diary ${diaryCount} · ToDo ${todoCount}${pendingCount > 0 ? ` (${pendingCount} unsynced)` : ''}`
                  : `日記 ${diaryCount}件 ・ ToDo ${todoCount}件${pendingCount > 0 ? `（未同期 ${pendingCount}）` : ''}`}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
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
                <span>{isSyncing ? t.header.syncing : t.settings.syncNow}</span>
              </button>

              {spreadsheetUrl ? (
                <a
                  href={spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-[#D8D4CA] bg-white px-3.5 text-[13px] font-medium text-[#232220] transition-colors hover:bg-[#FAF9F5]"
                >
                  <SheetLineIcon />
                  <span>
                    {lang === 'en' ? 'Open Google Sheet ↗' : 'Googleスプレッドシートを開く ↗'}
                  </span>
                </a>
              ) : (
                <p className="text-[12px] text-[#8A877F]">
                  {lang === 'en'
                    ? 'A yearly spreadsheet is automatically created in Google Drive when you save your first entry.'
                    : '最初の記録を保存すると、Googleドライブに年別スプレッドシートが自動作成されます。'}
                </p>
              )}

              {folderUrl && (
                <a
                  href={folderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[12px] text-[#5B7B6F] hover:underline"
                >
                  {lang === 'en' ? 'Open folder ↗' : 'フォルダを開く ↗'}
                </a>
              )}
            </div>

            <div className="border-t border-[#F0EEE7] pt-3">
              {!confirmDisconnect ? (
                <button
                  type="button"
                  onClick={() => setConfirmDisconnect(true)}
                  className="text-[12.5px] text-[#8A877F] transition-colors hover:text-[#B85D4B]"
                >
                  {lang === 'en'
                    ? 'Disconnect Google account (Sign out)'
                    : 'Google連携を解除する（ログアウト）'}
                </button>
              ) : pendingCount > 0 ? (
                <div className="space-y-3 rounded-[12px] border border-[#ECD7C9] bg-[#FDF6F0] px-4 py-3 text-[12.5px] leading-relaxed text-[#8E5332]">
                  <p>
                    {lang === 'en' ? (
                      <>
                        You have <strong className="tabular-nums">{pendingCount}</strong> unsynced{' '}
                        {pendingCount === 1 ? 'entry' : 'entries'}. To protect shared devices,
                        signing out clears all local diary/ToDo caches and settings on this browser.
                      </>
                    ) : (
                      <>
                        未同期の記録が <strong className="tabular-nums">{pendingCount}</strong>{' '}
                        件あります。共有PC対策のため、ログアウトするとこの端末内の日記・ToDoキャッシュと設定はすべて消去されます。
                      </>
                    )}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSyncAndDisconnect()}
                      disabled={syncingBeforeLogout || disconnecting}
                      className="rounded-lg bg-[#232220] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#353431] disabled:bg-[#C9C6BE]"
                    >
                      {syncingBeforeLogout
                        ? t.header.syncing
                        : lang === 'en'
                          ? 'Sync & sign out'
                          : '同期してからログアウト'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDisconnect()}
                      disabled={syncingBeforeLogout || disconnecting}
                      className="rounded-lg bg-[#B85D4B] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#A04E3E] disabled:opacity-60"
                    >
                      {disconnecting
                        ? lang === 'en'
                          ? 'Clearing…'
                          : '消去中…'
                        : lang === 'en'
                          ? 'Clear & sign out'
                          : 'そのまま消去してログアウト'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDisconnect(false)}
                      disabled={syncingBeforeLogout || disconnecting}
                      className="rounded-lg px-2.5 py-1.5 text-[12px] text-[#78756E] hover:bg-white/80"
                    >
                      {t.common.cancel}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#ECD7C9] bg-[#FDF6F0] px-3.5 py-2.5 text-[12px] text-[#8E5332]">
                  <span>
                    {lang === 'en'
                      ? 'Signing out clears all local caches and settings on this browser (your Google Drive files remain untouched).'
                      : 'ログアウトすると、共有PC対策のため端末内のキャッシュと設定はすべて消去されます（Googleドライブ上の記録はそのまま残ります）。'}
                  </span>
                  <div className="flex shrink-0 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmDisconnect(false)}
                      disabled={disconnecting}
                      className="rounded-md px-2.5 py-1 text-[#78756E] hover:bg-white/80"
                    >
                      {t.common.cancel}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDisconnect()}
                      disabled={disconnecting}
                      className="rounded-md bg-[#B85D4B] px-2.5 py-1 font-medium text-white hover:bg-[#A04E3E] disabled:opacity-60"
                    >
                      {disconnecting
                        ? lang === 'en'
                          ? 'Signing out…'
                          : '解除中…'
                        : t.settings.disconnect}
                    </button>
                  </div>
                </div>
              )}
              <p className="mt-2.5 text-[11.5px] leading-relaxed text-[#8A877F]">
                {lang === 'en' ? (
                  <>
                    You can also revoke access anytime from{' '}
                    <a
                      href="https://myaccount.google.com/permissions"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#5B7B6F] underline underline-offset-2 hover:opacity-80"
                    >
                      Google Account permissions ↗
                    </a>
                    .
                  </>
                ) : (
                  <>
                    Googleアカウント側でもアクセス権を取り消す場合は、
                    <a
                      href="https://myaccount.google.com/permissions"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#5B7B6F] underline underline-offset-2 hover:opacity-80"
                    >
                      Googleの権限設定画面 ↗
                    </a>
                    からいつでも解除できます。
                  </>
                )}
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-2.5 space-y-4">
            <p className="text-[13.5px] leading-[1.75] text-[#78756E]">
              {lang === 'en'
                ? 'Entries are currently saved only in this browser. Connect your Google account to auto-save to Google Drive and access them across devices.'
                : '現在は端末内のみで記録を保存しています。Googleアカウントを連携すると、ご自身のGoogleドライブへ自動保存され、スマートフォンやPCから同じ記録を開けます。'}
            </p>
            <p className="border-t border-[#F0EEE7] pt-3 text-[12px] leading-[1.7] text-[#8A877F]">
              {lang === 'en'
                ? 'Nothing is stored on our servers. Logpia accesses only the spreadsheets it creates, and guest entries merge automatically when you connect.'
                : '本文は開発者のサーバーには保存されません。Logpiaが作成した専用スプレッドシートのみにアクセスし、連携前に書いた記録も消さずに自動で統合されます。'}
            </p>
            <button
              type="button"
              onClick={onConnectGoogle}
              className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-[12px] border border-[#D8D4CA] bg-white px-4 text-[13.5px] font-medium text-[#232220] transition-colors hover:border-[#C5C1B6] hover:bg-[#FAF9F5] sm:w-auto sm:px-5"
            >
              <GoogleMarkIcon />
              <span>{t.settings.connectGoogle}</span>
            </button>
          </div>
        )}
      </section>

      {/* Tag management (add, rename, reorder, delete) */}
      <TagManagerCard
        tags={allTags}
        topTags={topTags}
        usageCounts={tagUsageCounts}
        onAddTag={onAddTag}
        onRenameTag={onRenameTag}
        onReorderTags={onReorderTags}
        onDeleteTag={onDeleteTag}
      />

      {/* OS-aware PWA Home Screen Install Card (hidden when already installed) */}
      <PwaSettingsCard pwa={pwa} />

      {/* Quiet Tips */}
      <section className="paper-card px-5 py-5">
        <h2 className="text-[13px] font-medium text-[#232220]">{t.settings.tipsTitle}</h2>
        <ul className="mt-2.5 space-y-2 text-[12.5px] leading-[1.7] text-[#78756E]">
          <li>
            {lang === 'en' ? (
              <>
                On desktop, press{' '}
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
                to log immediately.
              </>
            ) : (
              <>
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
              </>
            )}
          </li>
          <li>
            {lang === 'en'
              ? 'Tap any Diary or ToDo card to edit or convert it between Diary and ToDo.'
              : '日記やToDoのカードをタップすると、編集や相互変換（「ToDoへ変換」「日記へ変換」）ができます。'}
          </li>
          <li>
            {lang === 'en'
              ? 'Use "Copy for AI" in the Diary tab to paste reflections directly into Gemini, ChatGPT, or Claude.'
              : '日記タブの「AI用にコピー」を使うと、GeminiやGemini notebookへそのまま貼って振り返れます。'}
          </li>
        </ul>
      </section>

      {/* What's New / Changelog */}
      <button
        type="button"
        onClick={onOpenChangelog}
        className="paper-card flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-[#FAF9F5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D6F42]/30"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[13.5px] font-medium text-[#232220]">
              {t.changelog.menuLabel}
            </span>
            {hasUnreadChangelog && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#DCE6DF] bg-[#EFF6F1] px-2 py-0.5 text-[10px] font-medium tracking-[0.04em] text-[#1D6F42]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#1D6F42]" aria-hidden="true" />
                {t.changelog.newBadge}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[12px] text-[#8A877F]">{t.changelog.menuDesc}</p>
        </div>
        <span className="shrink-0 text-[13px] text-[#A5A29A]" aria-hidden="true">
          →
        </span>
      </button>

      {/* Quiet X share link */}
      <div className="flex justify-center pt-1">
        <a
          href={`https://x.com/intent/tweet?text=${encodeURIComponent(
            t.settings.shareXText,
          )}&url=${encodeURIComponent('https://logpia.hidapia.com')}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-full border border-[#E6E3DA] bg-white px-4 py-2 text-[12px] font-medium text-[#5B5852] transition-colors hover:border-[#CFCBC1] hover:text-[#232220]"
        >
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
            className="shrink-0"
          >
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
          </svg>
          <span>{t.settings.shareXButton}</span>
        </a>
      </div>

      {/* Legal & Operator links */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-2 pt-1 text-[12px] text-[#9A978F]">
        <div className="flex items-center gap-4">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault()
              onNavigate('/')
            }}
            className="hover:text-[#232220]"
          >
            {t.settings.lpLink}
          </a>
          <a
            href="/privacy"
            onClick={(e) => {
              e.preventDefault()
              onNavigate('/privacy')
            }}
            className="hover:text-[#232220]"
          >
            {t.settings.privacyLink}
          </a>
          <a
            href="/terms"
            onClick={(e) => {
              e.preventDefault()
              onNavigate('/terms')
            }}
            className="hover:text-[#232220]"
          >
            {t.settings.termsLink}
          </a>
        </div>
        <span>Hidapia Studio</span>
      </div>
    </div>
  )
}
