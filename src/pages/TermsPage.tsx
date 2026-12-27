import { BrandMark } from '../components/BrandMark'
import { LegalContactLink } from '../components/LegalContactLink'
import type { AppRoute } from '../hooks/usePathname'

interface LegalPageProps {
  onNavigate: (route: AppRoute) => void
}

export function TermsPage({ onNavigate }: LegalPageProps) {
  return (
    <div className="min-h-dvh bg-[#F7F6F2] text-[#232220]">
      <header className="sticky top-0 z-30 border-b border-[#E6E3DA]/60 bg-[#F7F6F2]/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[780px] items-center justify-between px-5 sm:px-8">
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
          <a
            href="/app"
            onClick={(e) => {
              e.preventDefault()
              onNavigate('/app')
            }}
            className="text-[13px] font-medium text-[#232220] hover:opacity-75"
          >
            アプリを開く →
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-[780px] px-5 py-12 sm:px-8">
        <article className="paper-card space-y-7 p-6 sm:p-10">
          <div>
            <h1 className="font-serif-jp text-[24px] font-semibold tracking-[0.02em] text-[#232220]">
              利用規約
            </h1>
            <p className="mt-2 text-[12.5px] text-[#8A877F]">
              最終更新日：2026年12月26日 ／ 運営：Hidapia Studio
            </p>
          </div>

          <section className="space-y-2.5 text-[14px] leading-[1.85] text-[#4B4944]">
            <h2 className="text-[15.5px] font-semibold text-[#232220]">1. サービスの提供</h2>
            <p>
              本サービス「Logpia」は、Hidapia Studio（以下「運営者」）が無償かつ現状有姿（AS-IS）で提供する日記・ToDo管理Webアプリケーションです。
            </p>
            <p>
              運営者は、本サービスの無期限の継続提供や特定目的への適合性、完全な無停止稼働を保証するものではありません。ただし、Google連携により記録されたデータはお客様ご自身のGoogleドライブ上のスプレッドシートへ保存されるため、万が一本サービスの提供を終了した場合でも、お客様の記録データ自体はそのままGoogleドライブ上に残ります。
            </p>
          </section>

          <section className="space-y-2.5 text-[14px] leading-[1.85] text-[#4B4944]">
            <h2 className="text-[15.5px] font-semibold text-[#232220]">2. データの管理責任</h2>
            <p>
              ローカル試用モードでのデータ、およびGoogleドライブ上のスプレッドシートのバックアップ・誤削除の防止・アクセス権限の管理は、お客様ご自身の責任で行っていただくものとします。
            </p>
          </section>

          <section className="space-y-2.5 text-[14px] leading-[1.85] text-[#4B4944]">
            <h2 className="text-[15.5px] font-semibold text-[#232220]">3. 禁止事項</h2>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>本サービスのサーバーやAPIに過度な負荷をかける行為</li>
              <li>不正アクセス、リバースエンジニアリングによる脆弱性の悪用、その他運営を妨害する行為</li>
              <li>法令または公序良俗に反する目的での利用</li>
              <li>第三者になりすまして本サービスを利用する行為</li>
            </ul>
          </section>

          <section className="space-y-2.5 text-[14px] leading-[1.85] text-[#4B4944]">
            <h2 className="text-[15.5px] font-semibold text-[#232220]">4. 免責事項</h2>
            <p>
              本サービスの利用または利用不能（外部APIの仕様変更、通信障害、Googleドライブの容量不足、ブラウザストレージの消去等を含みます）により生じたいかなる損害についても、運営者の故意または重過失による場合を除き、一切の責任を負いません。
            </p>
          </section>

          <section className="space-y-2.5 text-[14px] leading-[1.85] text-[#4B4944]">
            <h2 className="text-[15.5px] font-semibold text-[#232220]">5. 規約の変更</h2>
            <p>
              運営者は必要に応じて本規約を変更できるものとし、変更後の規約は本ページに掲載された時点から効力を生じるものとします。
            </p>
          </section>

          <section className="space-y-2.5 text-[14px] leading-[1.85] text-[#4B4944]">
            <h2 className="text-[15.5px] font-semibold text-[#232220]">6. お問い合わせ</h2>
            <p>
              本規約や本サービスに関するお問い合わせは、以下よりご連絡ください。
              <br />
              運営者：Hidapia Studio
              <br />
              お問い合わせ先：
              <LegalContactLink />
            </p>
          </section>
        </article>
      </main>

      <footer className="border-t border-[#E6E3DA] py-8">
        <div className="mx-auto flex max-w-[780px] items-center justify-between px-5 text-[12.5px] text-[#78756E] sm:px-8">
          <a
            href="/privacy"
            onClick={(e) => {
              e.preventDefault()
              onNavigate('/privacy')
            }}
            className="hover:text-[#232220]"
          >
            プライバシーポリシー
          </a>
          <span className="text-[#9A978F]">Hidapia Studio</span>
        </div>
      </footer>
    </div>
  )
}
