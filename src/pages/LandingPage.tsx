import { useEffect, useState } from 'react'
import { BrandMark } from '../components/BrandMark'
import { MoodIcon } from '../components/MoodIcons'
import type { AppRoute } from '../hooks/usePathname'
import { hasLocalUserData, loadWasConnected } from '../services/storage'
import { fetchAuthMe, hasAuthHintCookie } from '../services/syncApi'

interface LandingPageProps {
  onNavigate: (route: AppRoute) => void
}

const FEATURES = [
  {
    title: '3秒で吐き出せる軽さ',
    body: '日記もToDoも1画面から。PCの見開き画面でも、スマホでも迷わず書けます。',
  },
  {
    title: 'データは100%あなたのGoogleドライブに',
    body: '開発者のサーバーに日記は一切保存されません。もし将来サービスが終了しても、あなたの記録は綺麗な表のまま手元にずっと残ります。',
  },
  {
    title: 'そのままAIで振り返れる',
    body: '溜まったスプレッドシートはExcelやスプレッドシートで自由に集計できるほか、ワンタップコピーでGeminiやNotebookLMへ渡して自己分析にも使えます。',
  },
] as const

const FAQS = [
  {
    q: '無料で使えますか？',
    a: 'はい。基本機能はずっと無料で、広告も一切ありません。ご自身のGoogleドライブ容量の範囲内で安心して使い続けられます。',
  },
  {
    q: '日記の中身は開発者に見られますか？',
    a: 'いいえ。日記やToDoの本文は開発者のサーバーに保存しません。Googleドライブではアプリが作成した専用シートのみにアクセスする最小権限（drive.file）だけを使用します。',
  },
  {
    q: 'スマホでもアプリみたいに使える？',
    a: 'はい。iPhone・Androidともにホーム画面へ追加して、ブラウザ枠のないアプリ感覚で利用できます。Google連携をしておけばPCとも自動で同期されます。',
  },
  {
    q: 'GoogleフォームやGASの設定は必要ですか？',
    a: '一切不要です。Googleアカウントで連携ボタンを押すだけで、マイドライブに「SheetLog」フォルダと年別スプレッドシートを自動で作成します。',
  },
] as const

function AppPreviewMock() {
  return (
    <div
      className="mx-auto mt-10 max-w-[920px] rounded-[20px] border border-[#E6E3DA] bg-[#F7F6F2] p-3.5 shadow-[0_12px_36px_rgba(35,34,32,0.06)] sm:p-5"
      aria-label="SheetLog 見開き画面プレビュー"
    >
      {/* Mock header */}
      <div className="mb-3.5 flex items-center justify-between border-b border-[#E6E3DA]/80 px-2 pb-2.5">
        <div className="flex items-center gap-2">
          <BrandMark size={22} />
          <span className="font-brand text-[14px] font-medium tracking-[0.05em] text-[#232220]">
            SheetLog
          </span>
        </div>
        <div className="hidden items-center gap-5 text-[11.5px] text-[#8A877F] sm:flex">
          <span className="border-b-[1.5px] border-[#232220] pb-0.5 font-medium text-[#232220]">
            Home
          </span>
          <span>日記</span>
          <span>ToDo</span>
          <span>設定</span>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] text-[#5B7B6F]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#5B7B6F]" aria-hidden="true" />
          同期済み
        </span>
      </div>

      {/* Mock 2-column open spread */}
      <div className="grid grid-cols-1 gap-4 text-left md:grid-cols-[44fr_56fr]">
        {/* Left: Composer mock */}
        <div className="rounded-[14px] border border-[#E6E3DA] bg-white p-4">
          <div className="flex items-center justify-between border-b border-[#F0EEE7] pb-2 text-[11.5px] text-[#5B5852]">
            <span className="tabular-nums">2026/12/26 18:49</span>
            <span className="rounded-full bg-[#EFEDE7] px-2 py-0.5 text-[10.5px] text-[#78756E]">
              今
            </span>
          </div>
          <p className="mt-2.5 min-h-[54px] text-[12.5px] leading-relaxed text-[#232220]">
            帰りに散歩したら空がきれいだった。明日も少し早めに歩こう。
          </p>
          <div className="mt-2.5 grid h-7 grid-cols-2 rounded-lg bg-[#F4F2EC] p-0.5 text-[11px]">
            <span className="flex items-center justify-center rounded-md bg-white font-medium text-[#232220] shadow-xs">
              日記
            </span>
            <span className="flex items-center justify-center text-[#8A877F]">ToDo</span>
          </div>
          <div className="mt-2.5 grid grid-cols-5 gap-1">
            {([1, 2, 3, 4, 5] as const).map((lv) => (
              <div
                key={lv}
                className={`flex flex-col items-center justify-center rounded-xl py-1.5 ${
                  lv === 5 ? 'bg-[#FDF0E6] text-[#B66843]' : 'text-[#A5A29A]'
                }`}
              >
                <MoodIcon level={lv} size={16} active={lv === 5} />
              </div>
            ))}
          </div>
          <div className="mt-3 flex h-8 items-center justify-center rounded-[9px] bg-[#232220] text-[11.5px] font-medium text-white">
            記録する
          </div>
        </div>

        {/* Right: Today ToDo + Today Log mock */}
        <div className="space-y-3">
          <div>
            <p className="mb-1.5 px-1 text-[11px] font-medium text-[#78756E]">今日のToDo</p>
            <div className="divide-y divide-[#F0EEE7] rounded-[14px] border border-[#E6E3DA] bg-white px-3.5 py-1">
              <div className="flex items-center gap-2.5 py-2 text-[12px] text-[#232220]">
                <span className="h-4 w-0.5 rounded-full bg-[#B85D4B]" aria-hidden="true" />
                <span className="h-3.5 w-3.5 rounded-full border border-[#B85D4B]" aria-hidden="true" />
                <span className="flex-1 truncate">年末の予定を整理する</span>
                <span className="text-[10.5px] tabular-nums text-[#B85D4B]">今日</span>
              </div>
              <div className="flex items-center gap-2.5 py-2 text-[12px] text-[#232220]">
                <span className="h-4 w-0.5 rounded-full bg-[#7A9482]" aria-hidden="true" />
                <span className="h-3.5 w-3.5 rounded-full border border-[#7A9482]" aria-hidden="true" />
                <span className="flex-1 truncate">本屋で来年のペンを選ぶ</span>
                <span className="text-[10.5px] tabular-nums text-[#8A877F]">12/28（月）</span>
              </div>
            </div>
          </div>

          <div>
            <p className="mb-1.5 px-1 text-[11px] font-medium text-[#78756E]">今日のログ</p>
            <div className="rounded-[14px] border border-[#E6E3DA] bg-white px-3.5 py-3">
              <div className="flex items-center gap-1.5 text-[10.5px] text-[#9A978F]">
                <span className="tabular-nums">08:20</span>
                <span>·</span>
                <span className="inline-flex items-center gap-0.5 rounded-full bg-[#FDF0E6] px-1.5 py-0.5 text-[#B66843]">
                  <MoodIcon level={5} size={11} active />
                  最高
                </span>
              </div>
              <p className="mt-1.5 text-[12px] leading-relaxed text-[#232220]">
                朝のコーヒーが美味しい。静かな1日の始まり。
              </p>
              <span className="mt-1.5 inline-block text-[10.5px] text-[#9A978F]">#日常</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function LandingPage({ onNavigate }: LandingPageProps) {
  const [isReturning, setIsReturning] = useState<boolean>(
    () => hasLocalUserData() || loadWasConnected() || hasAuthHintCookie(),
  )

  useEffect(() => {
    if (!loadWasConnected() && !hasAuthHintCookie()) return
    let active = true
    fetchAuthMe()
      .then((me) => {
        if (active && me.authenticated) {
          setIsReturning(true)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="min-h-dvh bg-[#F7F6F2] text-[#232220]">
      {/* LP Header */}
      <header className="sticky top-0 z-30 border-b border-[#E6E3DA]/60 bg-[#F7F6F2]/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1040px] items-center justify-between px-5 sm:px-8">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault()
              onNavigate('/')
            }}
            className="inline-flex items-center gap-2.5 focus:outline-none"
          >
            <BrandMark size={30} />
            <span className="font-brand text-[19px] font-medium tracking-[0.05em] text-[#232220]">
              SheetLog
            </span>
          </a>

          <a
            href="/app"
            onClick={(e) => {
              e.preventDefault()
              onNavigate('/app')
            }}
            className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[13px] font-medium text-[#232220] transition-colors hover:bg-[#ECEAE2]/70"
          >
            <span>アプリを開く →</span>
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-[1040px] px-5 sm:px-8">
        {/* Section 1: First View */}
        <section className="pt-14 pb-16 text-center sm:pt-20 sm:pb-20">
          <h1 className="font-serif-jp mx-auto max-w-[780px] text-[30px] font-semibold leading-[1.42] tracking-[0.02em] text-[#232220] sm:text-[42px]">
            アプリが終わっても、
            <br className="sm:hidden" />
            日記は終わらない。
          </h1>
          <p className="mx-auto mt-5 max-w-[600px] text-[15px] leading-[1.85] text-[#5B5852] sm:text-[16px]">
            3秒で書いて、自分のGoogleスプレッドシートに一生残る手帳。
            <br className="hidden sm:inline" />
            面倒な設定も、アカウント登録もいりません。
          </p>

          <div className="mt-8 flex justify-center">
            <a
              href="/app"
              onClick={(e) => {
                e.preventDefault()
                onNavigate('/app')
              }}
              className="inline-flex h-12 items-center justify-center rounded-full bg-[#232220] px-8 text-[14.5px] font-medium text-[#FFFFFF] transition-colors hover:bg-[#353431]"
            >
              {isReturning ? '記録を続ける' : '登録なしで試してみる'}
            </a>
          </div>

          <AppPreviewMock />
        </section>

        {/* Section 2: 3 Quiet Features */}
        <section aria-label="SheetLogの特徴" className="border-t border-[#E6E3DA] py-16 sm:py-20">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="paper-card p-6">
                <h2 className="text-[15.5px] font-semibold leading-snug text-[#232220]">
                  {f.title}
                </h2>
                <p className="mt-3 text-[13.5px] leading-[1.8] text-[#5B5852]">
                  {f.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Section 3: FAQ (4 items) */}
        <section aria-label="よくある質問" className="border-t border-[#E6E3DA] py-16 sm:py-20">
          <h2 className="font-serif-jp text-center text-[22px] font-medium tracking-[0.03em] text-[#232220]">
            よくある質問
          </h2>

          <div className="mx-auto mt-10 max-w-[720px] divide-y divide-[#E6E3DA] border-t border-b border-[#E6E3DA]">
            {FAQS.map((item) => (
              <div key={item.q} className="py-5">
                <h3 className="text-[14.5px] font-medium text-[#232220]">{item.q}</h3>
                <p className="mt-2 text-[13.5px] leading-[1.8] text-[#5B5852]">{item.a}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Section 4: Footer */}
      <footer className="border-t border-[#E6E3DA] py-10">
        <div className="mx-auto flex max-w-[1040px] flex-col items-center justify-between gap-4 px-5 text-[12.5px] text-[#78756E] sm:flex-row sm:px-8">
          <div className="flex items-center gap-5">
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
            <a
              href="/terms"
              onClick={(e) => {
                e.preventDefault()
                onNavigate('/terms')
              }}
              className="hover:text-[#232220]"
            >
              利用規約
            </a>
          </div>
          <p className="text-[#9A978F]">運営：Hidapia Studio</p>
        </div>
      </footer>
    </div>
  )
}
