import { BrandMark } from '../components/BrandMark'
import { LanguageToggle } from '../components/LanguageToggle'
import { LegalContactLink } from '../components/LegalContactLink'
import type { AppRoute } from '../hooks/usePathname'
import { useI18n } from '../i18n/I18nContext'

interface LegalPageProps {
  onNavigate: (route: AppRoute) => void
}

export function PrivacyPage({ onNavigate }: LegalPageProps) {
  const { lang } = useI18n()
  const isEn = lang === 'en'

  return (
    <div className="min-h-dvh bg-[#F7F6F2] text-[#232220]">
      <header className="sticky top-0 z-30 border-b border-[#E6E3DA]/60 bg-[#F7F6F2]/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[780px] items-center justify-between gap-3 px-5 sm:px-8">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault()
              onNavigate('/')
            }}
            className="inline-flex items-center gap-2.5"
          >
            <BrandMark size={28} />
            <span className="font-brand text-[18px] font-medium tracking-[0.05em] text-[#232220]">
              Logpia
            </span>
          </a>
          <div className="flex items-center gap-3">
            <LanguageToggle compact />
            <a
              href="/app"
              onClick={(e) => {
                e.preventDefault()
                onNavigate('/app')
              }}
              className="text-[13px] font-medium text-[#232220] hover:opacity-75"
            >
              {isEn ? 'Open app →' : 'アプリを開く →'}
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[780px] px-5 py-12 sm:px-8">
        {isEn ? (
          <article className="paper-card space-y-7 p-6 sm:p-10">
            <div>
              <h1 className="font-serif-jp text-[24px] font-semibold tracking-[0.02em] text-[#232220]">
                Privacy Policy
              </h1>
              <p className="mt-2 text-[12.5px] text-[#8A877F]">
                Last updated: December 26, 2026 · Operator: Hidapia Studio
              </p>
            </div>

            <section className="space-y-2.5 text-[14px] leading-[1.85] text-[#4B4944]">
              <h2 className="text-[15.5px] font-semibold text-[#232220]">
                1. Information and Permissions We Access
              </h2>
              <p>
                Logpia (&ldquo;the Service&rdquo;) accesses the following information only when
                you choose to connect your Google account:
              </p>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>
                  <strong>Google Account profile (email, display name, profile photo)</strong>:
                  Used solely to authenticate your session and display the signed-in account.
                </li>
                <li>
                  <strong>
                    Google Drive access (
                    <code>https://www.googleapis.com/auth/drive.file</code>)
                  </strong>
                  : Used solely to create, read, and update Logpia&rsquo;s own spreadsheets inside
                  the <code>Logpia</code> folder (yearly <code>Logpia YYYY</code> diary files and{' '}
                  <code>Logpia ToDo</code>). Logpia never accesses your other Drive files or
                  folders.
                </li>
              </ul>
            </section>

            <section className="space-y-2.5 text-[14px] leading-[1.85] text-[#4B4944]">
              <h2 className="text-[15.5px] font-semibold text-[#232220]">
                2. Where Your Entries Live (Zero Server Storage)
              </h2>
              <p>
                Logpia has no database for user entries. Your diary text, ToDos, tags, mood
                ratings, due dates, and priorities are{' '}
                <strong>never stored, collected, or logged on our servers</strong>. Cloudflare
                Workers act strictly as an in-memory relay for Google API requests and do not
                persist or log journal content.
              </p>
              <p>
                Your entries reside only in your browser&rsquo;s local storage cache and in the
                spreadsheets inside your own Google Drive. OAuth tokens are encrypted with
                AES-256-GCM and stored solely on your device in an{' '}
                <code>HttpOnly; Secure; SameSite=Lax</code> cookie.
              </p>
            </section>

            <section className="space-y-2.5 text-[14px] leading-[1.85] text-[#4B4944]">
              <h2 className="text-[15.5px] font-semibold text-[#232220]">
                3. Google API Services User Data Policy (Limited Use)
              </h2>
              <p>
                Logpia&rsquo;s use and transfer to any other app of information received from Google
                APIs will adhere to the{' '}
                <a
                  href="https://developers.google.com/terms/api-services-user-data-policy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#5B7B6F] underline underline-offset-2"
                >
                  Google API Services User Data Policy
                </a>
                , including the Limited Use requirements.
              </p>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>We do not use Google Workspace data for advertising or targeting.</li>
                <li>We do not sell, rent, or transfer user data to third parties.</li>
                <li>
                  Google Workspace APIs are not used to develop, improve, or train generalized AI
                  and/or ML models.
                </li>
                <li>
                  Data is used strictly to provide user-facing journaling and ToDo synchronization
                  features.
                </li>
              </ul>
            </section>

            <section className="space-y-2.5 text-[14px] leading-[1.85] text-[#4B4944]">
              <h2 className="text-[15.5px] font-semibold text-[#232220]">
                4. Disconnecting and Deleting Data
              </h2>
              <p>You can disconnect Google Drive access at any time:</p>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>
                  Use <strong>Disconnect Google account (Sign out)</strong> in Settings to revoke
                  the session and clear all local browser caches and cookies.
                </li>
                <li>
                  Remove Logpia from your{' '}
                  <a
                    href="https://myaccount.google.com/permissions"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#5B7B6F] underline underline-offset-2"
                  >
                    Google Account permissions page
                  </a>
                  .
                </li>
              </ul>
              <p>
                Disconnecting never deletes the spreadsheets stored in your Google Drive — your
                entries stay safely in your account.
              </p>
            </section>

            <section className="space-y-2.5 text-[14px] leading-[1.85] text-[#4B4944]">
              <h2 className="text-[15.5px] font-semibold text-[#232220]">
                5. Analytics (Google Analytics)
              </h2>
              <p>
                Logpia uses Google Analytics to understand overall service usage (no journal
                content, ToDo text, tags, email addresses, or other personal information is ever
                sent).
              </p>
            </section>

            <section className="space-y-2.5 text-[14px] leading-[1.85] text-[#4B4944]">
              <h2 className="text-[15.5px] font-semibold text-[#232220]">6. Operator &amp; Contact</h2>
              <p>
                Operator: Hidapia Studio
                <br />
                Contact: <LegalContactLink />
              </p>
            </section>
          </article>
        ) : (
          <article className="paper-card space-y-7 p-6 sm:p-10">
            <div>
              <h1 className="font-serif-jp text-[24px] font-semibold tracking-[0.02em] text-[#232220]">
                プライバシーポリシー
              </h1>
              <p className="mt-2 text-[12.5px] text-[#8A877F]">
                最終更新日：2026年12月26日 ／ 運営：Hidapia Studio
              </p>
            </div>

            <section className="space-y-2.5 text-[14px] leading-[1.85] text-[#4B4944]">
              <h2 className="text-[15.5px] font-semibold text-[#232220]">1. 取得する情報と権限</h2>
              <p>
                Logpia（以下「本サービス」）は、Google連携を利用された場合に限り、以下の情報および権限を取得・使用します。
              </p>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>
                  <strong>Googleアカウント情報（メールアドレス・表示名・プロフィール画像）</strong>：ログイン状態の表示およびご本人確認のため。
                </li>
                <li>
                  <strong>Googleドライブへのアクセス権限（<code>https://www.googleapis.com/auth/drive.file</code>）</strong>：本サービス自身が作成した専用フォルダ「Logpia」内の年別スプレッドシート「Logpia YYYY」（日記）および「Logpia ToDo」（ToDo）を作成・読み書きするため。ユーザーが作成したその他のファイルやフォルダへは一切アクセスしません。
                </li>
              </ul>
            </section>

            <section className="space-y-2.5 text-[14px] leading-[1.85] text-[#4B4944]">
              <h2 className="text-[15.5px] font-semibold text-[#232220]">
                2. 日記・ToDoデータの保存場所（サーバー非保存）
              </h2>
              <p>
                本サービスはデータベースを使用していません。お客様が記録された日記・ToDoの本文、タグ、気分、期限、優先度などの記録データは、<strong>開発者のサーバーへ一切保存・収集・蓄積されません</strong>。同期処理時は Cloudflare Workers が通信中継（メモリ上の一時通過）のみを行い、記録データの保存・蓄積・ログ記録は一切行いません。
              </p>
              <p>
                記録データは、お客様のブラウザ内ストレージ（ローカルストレージ）およびお客様ご自身のGoogleドライブ上のスプレッドシートにのみ保存されます。認証に必要なOAuthトークンは、暗号化（AES-256-GCM）された上で <code>HttpOnly; Secure; SameSite=Lax</code> 属性のCookieとしてお客様の端末のみに保持されます。
              </p>
            </section>

            <section className="space-y-2.5 text-[14px] leading-[1.85] text-[#4B4944]">
              <h2 className="text-[15.5px] font-semibold text-[#232220]">
                3. Google API Services User Data Policy の遵守（Limited Use）
              </h2>
              <p>
                本サービスによる Google API から受け取った情報の使用および他のアプリへの転送は、
                <a
                  href="https://developers.google.com/terms/api-services-user-data-policy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#5B7B6F] underline underline-offset-2"
                >
                  Google API Services User Data Policy
                </a>
                （Limited Use 要件を含みます）を厳格に遵守します。
              </p>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>広告の配信やターゲティングのためにユーザーデータを使用しません。</li>
                <li>ユーザーデータを第三者へ販売・貸与・提供しません。</li>
                <li>AIモデルの学習・改善のためにユーザーデータを使用しません。</li>
                <li>本サービスの機能提供（日記・ToDoの保存および同期）に必要な範囲外での利用は一切行いません。</li>
              </ul>
            </section>

            <section className="space-y-2.5 text-[14px] leading-[1.85] text-[#4B4944]">
              <h2 className="text-[15.5px] font-semibold text-[#232220]">4. 連携解除およびデータ削除</h2>
              <p>
                Google連携は、いつでも以下のいずれかの方法で解除できます。
              </p>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>本サービスの「設定」タブにある「Google連携を解除する（ログアウト）」からログアウトする（端末内のセッションCookieとローカルキャッシュがすべて削除され、トークン失効処理が行われます）。</li>
                <li>
                  <a
                    href="https://myaccount.google.com/permissions"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#5B7B6F] underline underline-offset-2"
                  >
                    Googleアカウントの権限設定画面
                  </a>
                  から「Logpia」へのアクセス権を取り消す。
                </li>
              </ul>
              <p>
                連携を解除しても、ご自身のGoogleドライブ内に保存されたスプレッドシートは削除されず、そのままお客様の手元に残ります。
              </p>
            </section>

            <section className="space-y-2.5 text-[14px] leading-[1.85] text-[#4B4944]">
              <h2 className="text-[15.5px] font-semibold text-[#232220]">
                5. アクセス解析（Google Analytics）
              </h2>
              <p>
                利用状況の把握のため Google Analytics を使用しています（日記の内容や個人情報は一切送信されません）。
              </p>
            </section>

            <section className="space-y-2.5 text-[14px] leading-[1.85] text-[#4B4944]">
              <h2 className="text-[15.5px] font-semibold text-[#232220]">6. 運営者およびお問い合わせ</h2>
              <p>
                運営者：Hidapia Studio
                <br />
                お問い合わせ先：
                <LegalContactLink />
              </p>
            </section>
          </article>
        )}
      </main>

      <footer className="border-t border-[#E6E3DA] py-8">
        <div className="mx-auto flex max-w-[780px] items-center justify-between px-5 text-[12.5px] text-[#78756E] sm:px-8">
          <a
            href="/terms"
            onClick={(e) => {
              e.preventDefault()
              onNavigate('/terms')
            }}
            className="hover:text-[#232220]"
          >
            {isEn ? 'Terms of Service' : '利用規約'}
          </a>
          <span className="text-[#9A978F]">Hidapia Studio</span>
        </div>
      </footer>
    </div>
  )
}
