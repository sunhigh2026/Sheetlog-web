import { useEffect, useMemo, useRef, useState } from 'react'
import { BottomNav } from '../components/BottomNav'
import { BrandMark } from '../components/BrandMark'
import { SHOW_OAUTH_UNVERIFIED_NOTICE } from '../config'
import { ComposerCard } from '../components/ComposerCard'
import { DiaryCalendarCard } from '../components/DiaryCalendarCard'
import {
  ArrowRightIcon,
  CalendarIcon,
  CheckCircle2Icon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CircleIcon,
  FileSpreadsheetIcon,
  FolderOpenIcon,
  GoogleGIcon,
  LaptopIcon,
  RefreshCwIcon,
  SearchIcon,
  ShieldCheckIcon,
  SmartphoneIcon,
  SparklesIcon,
} from '../components/LpIcons'
import { MoodIcon } from '../components/MoodIcons'
import { TodoRow } from '../components/TodoRow'
import type { AppRoute } from '../hooks/usePathname'
import { hasLocalUserData, loadGuestMode, loadWasConnected } from '../services/storage'
import { fetchAuthMe, hasAuthHintCookie } from '../services/syncApi'
import {
  getMoodLabel,
  type DiaryEntry,
  type MoodLevel,
  type TabId,
  type TodoItem,
  type TodoPriority,
} from '../types/sheetlog'
import {
  addDays,
  formatShortDate,
  getJapaneseWeekday,
  getTodayDateString,
  parseDateParts,
} from '../utils/date'

interface LandingPageProps {
  onNavigate: (route: AppRoute, options?: { replace?: boolean; search?: string }) => void
}

interface DemoDiaryRow {
  id: string
  datetime: string
  text: string
  tags: string[]
  mood: MoodLevel | null
}

interface DemoTodoRow {
  id: string
  datetime: string
  text: string
  tags: string[]
  completed: boolean
  dueDate: string | null
  priority: TodoPriority | null
}

const DEFAULT_DEMO_TAGS = ['仕事', '日常', '学び', '健康', '買い物']

const AI_SCENARIOS = [
  {
    id: 'monthly',
    title: '月末のがんばり要約',
    subtitle: '短い1行メモから、忘れていた前進を抽出',
    prompt: '今月の良かったことと前進をまとめて',
    aiName: 'Gemini',
    responseLead:
      '今月は「初期設定の完了」「新しい習慣のスタート」など前進が4件ありました。忙しい週も1行メモが途切れず、気持ちが上向きになっています。',
    highlights: [
      '前日：新しい習慣の構想と記録をスタート（気分：よい）',
      '今日：初期設定まで一通り完了してひと安心（気分：よい）',
      '継続記録：今月は1行だけでも途切れず記録をキープ',
    ],
  },
  {
    id: 'mood',
    title: '気分の波を分析',
    subtitle: '気分ログと本文から、自分の回復パターンを発見',
    prompt: '落ち込んだ日と回復したきっかけは？',
    aiName: 'Claude',
    responseLead:
      '「いまいち」と記録した翌日に「散歩」「制作に集中」のタグがある日は、8割の確率で「よい」へ回復しています。小さなアウトプットが気分転換の鍵のようです。',
    highlights: [
      '下がりやすい傾向：睡眠不足やタスクが重なった水曜の夜',
      '回復のきっかけ：朝の15分散歩、または手を動かす制作作業',
      'おすすめ：モヤモヤした日は1行だけ吐き出して翌朝に回す',
    ],
  },
  {
    id: 'todo',
    title: '明日のToDo整理',
    subtitle: 'メモのモヤモヤと未完了タスクを優先順位づけ',
    prompt: '未完了タスクから明日やる3つを提案して',
    aiName: 'ChatGPT',
    responseLead:
      '未完了の7件から、期限が近い3つを明日の最優先に絞りました。残りの4件は週末枠へ回しても支障がないため、まずは午前中の1件に集中するのがおすすめです。',
    highlights: [
      '① 申請書類の確認（午前中・優先度：高）',
      '② スマホ実機での動作テスト（午後・優先度：中）',
      '③ 週末の買い物メモ整理（夕方・5分で完了）',
    ],
  },
  {
    id: 'radio',
    title: '過去ログ検索＆ラジオ',
    subtitle: '1年前の記録検索やGemini notebook音声振り返り',
    prompt: '去年の今頃、何に悩んでた？',
    aiName: 'Gemini notebook',
    responseLead:
      '昨年の今頃も「スケジュールの詰め込みすぎ」で少し迷っていましたが、連休明けには「ゆっくり休めて最高」と記録しています。Gemini notebookへ読み込めば、1年分の振り返りラジオも数分で生成できます。',
    highlights: [
      '去年のメモ：「予定を詰めすぎたかも…」と記録',
      '翌週のメモ：「スマホを置いて読書したら最高だった」',
      '音声オーバービュー：1年分のシートをそのまま対談ラジオ化',
    ],
  },
] as const

const PRIORITY_LABEL: Record<TodoPriority, string> = {
  high: '高',
  medium: '中',
  low: '低',
}

function buildFaqItems(year: number) {
  return [
    {
      q: '本当に無料ですか？あとから課金されることはありませんか？',
      a: '現在は基本機能を無料で提供しています。データ保存先があなた自身のGoogleドライブのため低コストで運営できており、事前のご案内なく勝手に課金されることはありません。',
    },
    {
      q: '書いた日記を開発者や他の人に見られることはありますか？',
      a: 'ありません。日記やToDoの内容は開発者のサーバーには一切保存せず、あなたのブラウザからあなた自身のGoogleドライブへ直接保存されます。お試しモードの場合も、お使いの端末のブラウザ内だけに保存され外部には送信されません。',
    },
    {
      q: 'Google連携すると、ドライブ内の他のファイルも見られてしまいますか？',
      a: `いいえ。Googleの最小権限スコープ（drive.file）のみを使用しているため、Logpia がアクセスできるのは Logpia 自身が作成した専用シート（Logpia ${year} など）だけです。ドライブ内にある他の書類や写真などは一切読み取れません。`,
    },
    ...(SHOW_OAUTH_UNVERIFIED_NOTICE
      ? [
          {
            q: 'ログイン時に「このアプリはGoogleで確認されていません」と出ました。大丈夫ですか？',
            a: '現在Googleの確認手続き中のため表示されますが、安全にご利用いただけます。①画面左下の「詳細」をクリック → ②一番下の「Logpia（安全ではないページ）に移動」をクリック → ③次の画面で「続行」を押すとログイン完了です。（技術的な補足：Logpia は最小権限スコープ drive.file のみを要求しており、ドライブ内の他のファイルへは一切アクセスしません）',
          },
        ]
      : []),
    {
      q: '作成されたスプレッドシートを自分で開いて編集したり、グラフを作ったりできますか？',
      a: 'はい、自由に活用できます。誤操作を防ぐため同期タブには警告付き保護をかけていますが、新しいタブを追加してグラフや集計表を作ったり、Excel形式で書き出したりするのは安全に行えます。万が一列を消してしまった場合も、同期を自動停止してデータを保護します。',
    },
    {
      q: 'iPhoneやAndroidのスマホアプリはありますか？',
      a: 'ストアからのダウンロード不要で、ホーム画面に追加すればアプリ感覚で1タップ起動できます。PCとスマホの両方でログインしておけば、書いた記録は自動で同期されます。',
    },
    {
      q: '途中で使うのをやめても、これまで書いた日記は残りますか？',
      a: `はい、ずっと手元に残ります。データはあなたのGoogleドライブ内に年別のスプレッドシート（Logpia ${year} など）として保存されているため、万が一サービスを使わなくなっても記録が消える心配はありません。`,
    },
    {
      q: 'セキュリティやデータ管理の詳しい仕組み（技術構成）を教えてください',
      a: (
        <div className="space-y-2.5">
          <p className="rounded-lg border border-[#ECD9BE] bg-[#FBF3E8] px-3 py-2 font-semibold text-[#1F2421]">
            一言でいうと：運営サーバーに日記を持たず、Logpia が作成したファイル以外に触れません。
          </p>
          <p>
            Logpia は「開発者側に日記データを一切持たない」前提で、最小権限・サーバー非保存の構成で設計しています。
          </p>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong className="font-semibold text-[#1F2421]">保存先とサーバー構成：</strong>
              フロントエンド（React）と中継API（Cloudflare Workers）で構成されています。中継APIは認証とGoogle API通信の橋渡しのみを行い、データベース（KV / D1等）やサーバーログに日記・ToDoの本文を一切保存・出力しません。データはあなた自身のGoogleドライブ（<code className="rounded bg-[#F2EFE9] px-1 py-0.5 text-[12.5px]">Logpia</code> フォルダ）にのみ保存されます。
            </li>
            <li>
              <strong className="font-semibold text-[#1F2421]">最小権限のGoogle連携：</strong>
              OAuth 2.0（PKCE / <code className="rounded bg-[#F2EFE9] px-1 py-0.5 text-[12.5px]">state</code> 検証付き）で、<code className="rounded bg-[#F2EFE9] px-1 py-0.5 text-[12.5px]">drive.file</code> と基本プロフィール（<code className="rounded bg-[#F2EFE9] px-1 py-0.5 text-[12.5px]">openid email profile</code>）のみを要求します。ドライブ全体や他シートの閲覧権限は持たないため、Logpia が作成した専用ファイル以外には技術的にアクセスできません。
            </li>
            <li>
              <strong className="font-semibold text-[#1F2421]">セッションとキャッシュ保護：</strong>
              セッション情報は <code className="rounded bg-[#F2EFE9] px-1 py-0.5 text-[12.5px]">HttpOnly / Secure / SameSite=Lax</code> 属性付きで保護し、すべてのAPI通信にはキャッシュ無効化（<code className="rounded bg-[#F2EFE9] px-1 py-0.5 text-[12.5px]">Cache-Control: no-store</code>）を設定して端末・ネットワーク上でのデータ混線を防いでいます。
            </li>
            <li>
              <strong className="font-semibold text-[#1F2421]">スプレッドシートのデータ保護：</strong>
              シートへの書き込みはすべて <code className="rounded bg-[#F2EFE9] px-1 py-0.5 text-[12.5px]">valueInputOption: RAW</code> で行い、数式インジェクションを防止しています。あわせて1行目ヘッダー検証ガードと警告付きシート保護により、誤編集によるデータ破損を防ぎます。
            </li>
          </ul>
        </div>
      ),
    },
  ]
}

function buildSampleMonthDiary(year: number, month: number, today: string): DiaryEntry[] {
  const { day: todayDay } = parseDateParts(today)
  const moodCycle: MoodLevel[] = [4, 3, 4, 2, 4, 5, 4, 3, 5, 4, 4, 3, 4, 5, 2, 4, 3, 4, 5, 4, 4]
  const sampleBodies = [
    '夕方に少し散歩したら気分がすっきりした。',
    '気になっていたタスクが1つ片付いた。',
    'コーヒーがおいしくてほっと一息。',
    '今日は早めに休むことにした。',
    '読みかけの本を10ページ進められた。',
  ]
  const sampleMorningBodies = [
    '朝の空気が気持ちよかった。',
    '予定を3つだけに絞ってスタート。',
    'よく眠れて頭が軽い。',
  ]
  const skipOffsets = new Set([3, 7, 12, 16, 20, 29])
  const doubleEntryDays = new Set([5, 11, todayDay])
  const entries: DiaryEntry[] = []

  for (let d = 1; d <= todayDay; d += 1) {
    if (d !== todayDay && skipOffsets.has(d)) continue
    const iso = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    const mood = moodCycle[(d - 1) % moodCycle.length]
    const weekday = getJapaneseWeekday(iso)
    entries.push({
      id: `sample-cal-${d}`,
      type: 'diary',
      date: iso,
      time: '20:30',
      weekday,
      mood,
      tags: ['日常'],
      body: sampleBodies[(d - 1) % sampleBodies.length],
      year,
      updatedAt: `${iso}T20:30:00.000Z`,
      syncStatus: 'synced',
    })
    if (doubleEntryDays.has(d)) {
      entries.push({
        id: `sample-cal-${d}-am`,
        type: 'diary',
        date: iso,
        time: '08:15',
        weekday,
        mood: d === todayDay ? 4 : mood,
        tags: ['朝'],
        body: sampleMorningBodies[(d - 1) % sampleMorningBodies.length],
        year,
        updatedAt: `${iso}T08:15:00.000Z`,
        syncStatus: 'synced',
      })
    }
  }
  return entries
}

export function LandingPage({ onNavigate }: LandingPageProps) {
  const [isReturning, setIsReturning] = useState<boolean>(
    () =>
      hasLocalUserData() || loadGuestMode() || loadWasConnected() || hasAuthHintCookie(),
  )

  useEffect(() => {
    let active = true
    void fetchAuthMe()
      .then((res) => {
        if (active && res.authenticated) {
          setIsReturning(true)
        }
      })
      .catch(() => {
        // ignore unauthenticated/offline check on LP
      })
    return () => {
      active = false
    }
  }, [])

  const dates = useMemo(() => {
    const today = getTodayDateString()
    const yesterday = addDays(today, -1)
    const tomorrow = addDays(today, 1)
    const fourDaysLater = addDays(today, 4)
    const { year, month } = parseDateParts(today)
    return {
      today,
      yesterday,
      tomorrow,
      fourDaysLater,
      year,
      month,
    }
  }, [])

  const sampleMonthDiary = useMemo(
    () => buildSampleMonthDiary(dates.year, dates.month, dates.today),
    [dates.year, dates.month, dates.today],
  )
  const [calViewYear, setCalViewYear] = useState<number>(() => dates.year)
  const [calViewMonth, setCalViewMonth] = useState<number>(() => dates.month - 1)
  const [calSelectedDate, setCalSelectedDate] = useState<string | null>(null)

  const faqItems = useMemo(() => buildFaqItems(dates.year), [dates.year])

  // Real mobile preview state inside the hero smartphone frame
  const phoneRef = useRef<HTMLDivElement | null>(null)
  const [phoneTab, setPhoneTab] = useState<TabId>('home')
  const [sheetTab, setSheetTab] = useState<'diary' | 'todo'>('diary')
  const [availableTags, setAvailableTags] = useState<string[]>(DEFAULT_DEMO_TAGS)
  const [justAddedId, setJustAddedId] = useState<string | null>(null)

  const [demoDiaryRows, setDemoDiaryRows] = useState<DemoDiaryRow[]>(() => [
    {
      id: 'd-2',
      datetime: `${dates.today} 10:06`,
      text: '朝のコーヒーがおいしい。今日もいいペースで始められそう。',
      tags: ['日常'],
      mood: 4,
    },
    {
      id: 'd-1',
      datetime: `${dates.yesterday} 21:15`,
      text: '自分のスプレッドシートに残る日記、安心感がすごい。',
      tags: ['学び'],
      mood: 5,
    },
  ])

  const [demoTodoRows, setDemoTodoRows] = useState<DemoTodoRow[]>(() => [
    {
      id: 't-2',
      datetime: `${dates.today} 09:30`,
      text: 'スマホのホーム画面にLogpiaを追加',
      tags: ['仕事'],
      completed: false,
      dueDate: dates.tomorrow,
      priority: 'high',
    },
    {
      id: 't-1',
      datetime: `${dates.yesterday} 18:00`,
      text: '月末にGeminiで今月の振り返りをする',
      tags: ['日常'],
      completed: false,
      dueDate: dates.fourDaysLater,
      priority: 'medium',
    },
  ])

  const incompleteTodoCount = useMemo(
    () => demoTodoRows.filter((row) => !row.completed).length,
    [demoTodoRows],
  )

  const handleAddCustomTag = (tag: string) => {
    const trimmed = tag.trim()
    if (!trimmed) return false
    setAvailableTags((prev) => (prev.includes(trimmed) ? prev : [...prev, trimmed]))
    return true
  }

  const handleSubmitDiary = async (data: {
    date: string
    time: string
    mood: MoodLevel | null
    tags: string[]
    body: string
  }) => {
    const newId = `d-${Date.now()}`
    const newRow: DemoDiaryRow = {
      id: newId,
      datetime: `${data.date} ${data.time}`,
      text: data.body,
      tags: data.tags,
      mood: data.mood,
    }
    setDemoDiaryRows((prev) => [newRow, ...prev])
    setSheetTab('diary')
    setJustAddedId(newId)
    window.setTimeout(() => setJustAddedId(null), 3200)
  }

  const handleSubmitTodo = async (data: {
    createdAt: string
    priority?: TodoPriority | null
    dueDate?: string | null
    tags: string[]
    content: string
  }) => {
    const newId = `t-${Date.now()}`
    const newRow: DemoTodoRow = {
      id: newId,
      datetime: data.createdAt,
      text: data.content,
      tags: data.tags,
      completed: false,
      dueDate: data.dueDate ?? null,
      priority: data.priority ?? null,
    }
    setDemoTodoRows((prev) => [newRow, ...prev])
    setSheetTab('todo')
    setJustAddedId(newId)
    window.setTimeout(() => setJustAddedId(null), 3200)
  }

  const toggleDemoTodo = (id: string) => {
    setDemoTodoRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, completed: !row.completed } : row)),
    )
  }

  // Bento card 2 interactive real TodoRow items
  const [bentoTodos, setBentoTodos] = useState<TodoItem[]>(() => [
    {
      id: 'bt-1',
      type: 'todo',
      createdAt: `${dates.today} 09:00`,
      status: '未完了',
      priority: 'high',
      dueDate: dates.today,
      tags: ['買い物'],
      content: '週末の買い物メモ整理',
      updatedAt: `${dates.today}T09:00:00.000Z`,
      syncStatus: 'synced',
    },
    {
      id: 'bt-2',
      type: 'todo',
      createdAt: `${dates.yesterday} 18:00`,
      status: '未完了',
      priority: 'medium',
      dueDate: dates.fourDaysLater,
      tags: ['振り返り'],
      content: '月末の振り返りをする',
      updatedAt: `${dates.yesterday}T18:00:00.000Z`,
      syncStatus: 'synced',
    },
    {
      id: 'bt-3',
      type: 'todo',
      createdAt: `${dates.yesterday} 10:00`,
      status: '完了',
      priority: 'low',
      dueDate: null,
      tags: ['設定'],
      content: 'ホーム画面にLogpia追加',
      updatedAt: `${dates.yesterday}T10:00:00.000Z`,
      syncStatus: 'synced',
    },
  ])

  const toggleBentoTodo = (id: string) => {
    setBentoTodos((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, status: item.status === '完了' ? '未完了' : '完了' }
          : item,
      ),
    )
  }

  // AI scenario tabs & FAQ accordion (default open: Google Drive permissions Q&A)
  const [activeAiId, setActiveAiId] = useState<string>('monthly')
  const activeScenario =
    AI_SCENARIOS.find((s) => s.id === activeAiId) ?? AI_SCENARIOS[0]
  const [openFaqIndex, setOpenFaqIndex] = useState<number>(2)
  const [emptyCalDate, setEmptyCalDate] = useState<string | null>(null)

  const handleOpenApp = () => onNavigate('/app')
  const handleOpenGuest = () => onNavigate('/app', { search: '?mode=guest' })
  const scrollToPhoneDemo = () => {
    setPhoneTab('home')
    phoneRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const primaryCtaLabel = isReturning ? '記録を続ける' : 'Googleで無料スタート'
  const headerCtaLabel = isReturning ? '日記画面を開く' : '無料で始める'

  const [phoneClockTime] = useState(() => {
    const now = new Date()
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  })

  return (
    <div
      className="min-h-screen flex flex-col antialiased selection:bg-[#1D6F42]/20 selection:text-[#1F2421]"
      style={{
        backgroundColor: 'var(--lp-paper)',
        color: '#1F2421',
        fontFamily: "'Noto Sans JP', -apple-system, BlinkMacSystemFont, sans-serif",
      }}
    >
      {/* (A) ヘッダー */}
      <header className="sticky top-0 z-40 border-b border-[#EAE5DA] bg-[#FAF9F5]/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <button
            type="button"
            aria-label="Logpia トップへ戻る"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-2.5 cursor-pointer py-1"
          >
            <BrandMark size={34} />
            <span className="font-serif-brand text-[21px] font-semibold tracking-tight text-[#1F2421]">
              Logpia
            </span>
          </button>

          <nav aria-label="ページ内ナビゲーション" className="hidden md:flex items-center gap-7 text-sm text-[#555C57]">
            <a href="#why-continue" className="hover:text-[#1F2421] transition-colors">
              続けやすさ
            </a>
            <a href="#features" className="hover:text-[#1F2421] transition-colors">
              機能
            </a>
            <a href="#security" className="hover:text-[#1F2421] transition-colors">
              安心設計
            </a>
            <a href="#ai-integration" className="hover:text-[#1F2421] transition-colors">
              AI連携
            </a>
            <a href="#faq" className="hover:text-[#1F2421] transition-colors">
              よくある質問
            </a>
          </nav>

          <button
            type="button"
            onClick={handleOpenApp}
            className="inline-flex min-h-[40px] items-center justify-center px-4 py-2 rounded-xl bg-[#1D6F42] hover:bg-[#165934] text-white text-sm font-medium transition-colors shadow-sm cursor-pointer"
          >
            {headerCtaLabel}
          </button>
        </div>
        <nav
          aria-label="モバイルページ内ナビゲーション"
          className="md:hidden flex items-center justify-center gap-5 border-t border-[#EAE5DA]/70 px-4 py-2 text-xs font-medium text-[#555C57]"
        >
          <a href="#features" className="hover:text-[#1F2421] transition-colors">
            機能
          </a>
          <a href="#security" className="hover:text-[#1F2421] transition-colors">
            安心設計
          </a>
          <a href="#faq" className="hover:text-[#1F2421] transition-colors">
            よくある質問
          </a>
        </nav>
      </header>

      <main className="flex-1">
        {/* (B) ヒーローセクション（左：コピー＆CTA / 右：実際のスマホ画面＋ライブシート反映） */}
        <section className="lp-grid-paper py-10 sm:py-14 lg:py-16 px-4 sm:px-6">
          <div className="max-w-[1280px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-start">
            {/* 左カラム：コピー＆CTA */}
            <div className="lg:col-span-5 lg:pt-8">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#FBF3E8] border border-[#ECD9BE] text-[#7A5120] text-xs font-medium mb-6">
                <FileSpreadsheetIcon className="w-3.5 h-3.5 text-[#D49A5A]" />
                <span>インストール不要・Googleドライブに自動保存</span>
              </div>

              <h1 className="font-serif-jp text-[28px] sm:text-[35px] lg:text-[33px] xl:text-[38px] font-bold tracking-[-0.02em] text-[#1F2421] leading-[1.35] mb-5">
                毎日の日記を、あなたの
                <br className="hidden sm:inline" />{' '}
                <span className="whitespace-nowrap">
                  <span className="text-[#1D6F42] lp-amber-marker">Googleスプレッドシート</span>へ。
                </span>
              </h1>

              <p className="text-base sm:text-[17px] text-[#555C57] leading-relaxed mb-7">
                思いついた1行日記も、今日のToDoも。開発者のサーバーには保存せず、ブラウザからそのまま
                <strong className="font-semibold text-[#1F2421]">
                  あなた自身のGoogleドライブ
                </strong>
                に自動でたまる安心の日記帳です。
              </p>

              <div className="flex flex-col sm:flex-row gap-3 mb-3">
                <button
                  type="button"
                  onClick={handleOpenApp}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2.5 px-6 py-3 rounded-xl bg-[#1D6F42] hover:bg-[#165934] text-white font-medium text-sm sm:text-[15px] whitespace-nowrap transition-all shadow-sm cursor-pointer"
                >
                  {!isReturning && (
                    <span className="bg-white rounded-full p-1 flex items-center justify-center shrink-0">
                      <GoogleGIcon className="w-3.5 h-3.5" />
                    </span>
                  )}
                  <span>{primaryCtaLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={scrollToPhoneDemo}
                  className="inline-flex min-h-[48px] items-center justify-center gap-1.5 px-5 py-3 rounded-xl bg-white hover:bg-[#F2EFE9] text-[#1F2421] border border-[#DDD7C9] font-medium text-sm sm:text-[15px] whitespace-nowrap transition-colors cursor-pointer"
                >
                  <span>画面を試す</span>
                  <span aria-hidden="true" className="lg:hidden">↓</span>
                  <span aria-hidden="true" className="hidden lg:inline">→</span>
                </button>
              </div>

              <p className="text-xs text-[#555C57] mb-5 leading-relaxed">
                ※Logpiaが作った日記ファイルだけを使います。写真や他の書類は一切見えません。
                <a
                  href="#security"
                  className="inline-block whitespace-nowrap text-[#1D6F42] font-medium underline underline-offset-2 hover:opacity-80 ml-0.5"
                >
                  安全性の仕組みを見る
                </a>
              </p>

              {/* 3つの小チェック（重複を整理） */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm text-[#555C57]">
                {[
                  'スマホ・PCからすぐ書ける',
                  '現在は基本機能すべて無料',
                  'やめても記録は手元に残る',
                ].map((item) => (
                  <div key={item} className="flex items-center gap-1.5">
                    <CheckIcon className="w-4 h-4 text-[#1D6F42] shrink-0" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* 右カラム：実際のスマホ版Logpia画面のはめ込み ＋ ライブシートプレビュー（xl+は横並び） */}
            <div ref={phoneRef} className="lg:col-span-7 scroll-mt-20 flex flex-col xl:flex-row items-center xl:items-start justify-center gap-4 min-w-0">
              <div className="flex flex-col items-center gap-2 shrink-0 w-full max-w-[336px]">
              {/* スマホフレーム */}
              <div className="w-full rounded-[38px] bg-[#1F2421] p-[8px] shadow-[0_22px_55px_rgba(31,36,33,0.16)] ring-1 ring-black/10">
                <div className="overflow-hidden rounded-[30px] bg-[#F7F6F2] flex flex-col">
                  {/* ステータスバー */}
                  <div className="flex items-center justify-between px-6 pt-2 pb-1 text-[11px] font-semibold text-[#232220] select-none">
                    <span className="tabular-nums">{phoneClockTime}</span>
                    <div className="h-[16px] w-[68px] rounded-full bg-[#1F2421]" aria-hidden="true" />
                    <div className="flex items-center gap-1 text-[#232220]" aria-hidden="true">
                      <span className="inline-block w-3 h-2 rounded-[2px] border border-[#232220]/70 relative">
                        <span className="absolute inset-[1px] right-[2px] bg-[#232220] rounded-[1px]" />
                      </span>
                    </div>
                  </div>

                  {/* 実際のモバイルヘッダー */}
                  <div className="flex h-10 items-center justify-between px-4 border-b border-[#EFECE4]/70">
                    <BrandMark size={24} />
                    <div className="flex items-center gap-1.5 text-[11px] text-[#5D645E]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#D49A5A]" />
                      <span>お試し動作</span>
                    </div>
                  </div>

                  {/* 実際のモバイル画面コンテンツ */}
                  <div className="no-scrollbar max-h-[468px] overflow-y-auto px-3 py-2.5 space-y-3">
                    {phoneTab === 'home' && (
                      <>
                        <ComposerCard
                          today={dates.today}
                          availableTags={availableTags}
                          topTags={availableTags.slice(0, 5)}
                          onAddCustomTag={handleAddCustomTag}
                          onSubmitDiary={handleSubmitDiary}
                          onSubmitTodo={handleSubmitTodo}
                        />

                        {demoDiaryRows.length > 0 && (
                          <div className="pt-1 space-y-2">
                            <div className="flex items-center justify-between px-1">
                              <span className="text-[11px] font-semibold text-[#78756E]">
                                今日のログ
                              </span>
                              <button
                                type="button"
                                onClick={() => setPhoneTab('diary')}
                                className="text-[11px] text-[#5B7B6F] hover:underline cursor-pointer"
                              >
                                一覧 →
                              </button>
                            </div>
                            <div className="paper-card px-3.5 py-2.5">
                              <div className="flex items-center gap-1.5 text-[11px] text-[#5D645E] mb-1">
                                <span className="tabular-nums">
                                  {demoDiaryRows[0].datetime.slice(11)}
                                </span>
                                {demoDiaryRows[0].mood !== null && (
                                  <>
                                    <span>・</span>
                                    <MoodIcon
                                      level={demoDiaryRows[0].mood}
                                      size={13}
                                      active
                                    />
                                    <span>{getMoodLabel(demoDiaryRows[0].mood)}</span>
                                  </>
                                )}
                              </div>
                              <p className="text-[13px] leading-relaxed text-[#232220]">
                                {demoDiaryRows[0].text}
                              </p>
                            </div>
                          </div>
                        )}
                      </>
                    )}

                    {phoneTab === 'diary' && (
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between px-1">
                          <span className="text-xs font-semibold text-[#232220]">
                            日記（{demoDiaryRows.length}件）
                          </span>
                          <button
                            type="button"
                            onClick={() => setPhoneTab('home')}
                            className="text-[11px] text-[#5B7B6F] font-medium cursor-pointer"
                          >
                            + 書く
                          </button>
                        </div>
                        {demoDiaryRows.map((row) => (
                          <div
                            key={row.id}
                            className="paper-card px-3.5 py-3 space-y-1.5 animate-fade-slide"
                          >
                            <div className="flex items-center gap-1.5 text-[11px] text-[#5D645E]">
                              <span className="tabular-nums">
                                {row.datetime.slice(5)}
                              </span>
                              {row.mood !== null && (
                                <>
                                  <span>・</span>
                                  <MoodIcon level={row.mood} size={13} active />
                                  <span>{getMoodLabel(row.mood)}</span>
                                </>
                              )}
                            </div>
                            <p className="text-[13px] leading-relaxed text-[#232220]">
                              {row.text}
                            </p>
                            {row.tags.length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {row.tags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="rounded-full bg-[#F3F1EB] px-2 py-0.5 text-[10px] text-[#5B7B6F]"
                                  >
                                    #{tag}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {phoneTab === 'todo' && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between px-1">
                          <span className="text-xs font-semibold text-[#232220]">
                            ToDo（未完了 {incompleteTodoCount}件）
                          </span>
                          <button
                            type="button"
                            onClick={() => setPhoneTab('home')}
                            className="text-[11px] text-[#5B7B6F] font-medium cursor-pointer"
                          >
                            + 追加
                          </button>
                        </div>
                        {demoTodoRows.map((row) => (
                          <button
                            key={row.id}
                            type="button"
                            onClick={() => toggleDemoTodo(row.id)}
                            className="paper-card w-full px-3.5 py-3 text-left flex items-start gap-2.5 cursor-pointer hover:bg-[#FAF9F5] transition-colors"
                          >
                            {row.completed ? (
                              <CheckCircle2Icon className="w-4 h-4 text-[#5B7B6F] shrink-0 mt-0.5" />
                            ) : (
                              <CircleIcon className="w-4 h-4 text-[#C2BEB4] shrink-0 mt-0.5" />
                            )}
                            <div className="min-w-0 flex-1">
                              <p
                                className={`text-[13px] leading-snug ${
                                  row.completed
                                    ? 'line-through text-[#6B6862]'
                                    : 'text-[#232220]'
                                }`}
                              >
                                {row.text}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-[#5D645E]">
                                {row.dueDate && (
                                  <span>期限 {formatShortDate(row.dueDate)}</span>
                                )}
                                {row.priority && (
                                  <span className="rounded bg-[#F3F1EB] px-1.5 py-0.5 text-[#555C57]">
                                    優先度：{PRIORITY_LABEL[row.priority]}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}

                    {phoneTab === 'settings' && (
                      <div className="paper-card p-4 space-y-3 text-center">
                        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-[#EAF4EE] text-[#1D6F42]">
                          <FileSpreadsheetIcon className="w-5 h-5" />
                        </div>
                        <div className="space-y-1">
                          <p className="text-xs font-semibold text-[#232220]">
                            Googleドライブ連携
                          </p>
                          <p className="text-[11px] leading-relaxed text-[#78756E]">
                            実際のアプリ画面でGoogleアカウントと連携すると、あなた専用のシートに自動保存されます。
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleOpenApp}
                          className="w-full rounded-xl bg-[#1D6F42] py-2 text-xs font-medium text-white hover:bg-[#165934] transition-colors cursor-pointer"
                        >
                          Logpiaを開く
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 実際のモバイル下部ナビゲーション */}
                  <BottomNav
                    activeTab={phoneTab}
                    onSelectTab={setPhoneTab}
                    incompleteTodoCount={incompleteTodoCount}
                    embedded
                  />
                </div>
              </div>
              <p className="text-center text-[11px] text-[#5D645E] leading-snug">
                ※この画面はブラウザ上のお試し動作です（送信されません）
              </p>
              </div>

              {/* リアルタイム反映スプレッドシートプレビュー（xl+はスマホの右横に表示） */}
              <div className="w-full max-w-[460px] xl:max-w-none xl:flex-1 min-w-0 rounded-2xl border border-[#E6E2D8] bg-[#FAF9F5] p-3.5 shadow-[0_6px_22px_rgba(31,36,33,0.04)]">
                {justAddedId && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="mb-2 rounded-lg border border-[#ECD9BE] bg-[#FBF3E8] px-2.5 py-1.5 text-[11px] font-medium text-[#7A5120]"
                  >
                    シートに1行追加しました！
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#1F2421] min-w-0">
                    <FileSpreadsheetIcon className="w-4 h-4 text-[#1D6F42] shrink-0" />
                    <span className="whitespace-nowrap">{sheetTab === 'diary' ? `Logpia ${dates.year}` : 'Logpia ToDo'}</span>
                    <span className="text-[10px] text-[#5D645E] font-normal truncate hidden sm:inline">
                      （入力すると即反映）
                    </span>
                  </div>
                  <div role="tablist" aria-label="プレビューシート切替" className="flex items-center gap-1 text-[11px] shrink-0">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={sheetTab === 'diary'}
                      onClick={() => setSheetTab('diary')}
                      className={`px-2 py-1 rounded-t-md border-b-2 font-medium transition-colors cursor-pointer ${
                        sheetTab === 'diary'
                          ? 'border-[#1D6F42] text-[#1D6F42] bg-white'
                          : 'border-transparent text-[#5D645E] hover:text-[#1F2421]'
                      }`}
                    >
                      日記
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={sheetTab === 'todo'}
                      onClick={() => setSheetTab('todo')}
                      className={`px-2 py-1 rounded-t-md border-b-2 font-medium transition-colors cursor-pointer ${
                        sheetTab === 'todo'
                          ? 'border-[#1D6F42] text-[#1D6F42] bg-white'
                          : 'border-transparent text-[#5D645E] hover:text-[#1F2421]'
                      }`}
                    >
                      ToDo
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-[#E6E2D8] bg-white overflow-x-auto no-scrollbar">
                  {sheetTab === 'diary' ? (
                    <table className="w-full table-fixed text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-[#F2EFE9] text-[#555C57] border-b border-[#E6E2D8]">
                          <th className="w-[74px] py-1.5 px-2 font-medium whitespace-nowrap">日時</th>
                          <th className="py-1.5 px-2 font-medium">本文</th>
                          <th className="w-[46px] py-1.5 px-2 font-medium whitespace-nowrap">タグ</th>
                          <th className="w-[38px] py-1.5 px-2 text-center font-medium whitespace-nowrap">気分</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0ECE2]">
                        {demoDiaryRows.slice(0, 3).map((row) => (
                          <tr
                            key={row.id}
                            className={justAddedId === row.id ? 'animate-row-add' : ''}
                          >
                            <td className="py-2 px-2 text-[#5D645E] whitespace-nowrap font-mono text-[10px]">
                              {row.datetime.slice(5)}
                            </td>
                            <td className="py-2 px-2 text-[#1F2421] truncate">
                              {row.text}
                            </td>
                            <td className="py-2 px-2 text-[#555C57] truncate text-[10.5px]">
                              {row.tags.join(', ') || '—'}
                            </td>
                            <td className="py-2 px-2 text-center text-[#1D6F42] font-medium whitespace-nowrap">
                              {row.mood ?? ''}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <table className="w-full table-fixed text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-[#F2EFE9] text-[#555C57] border-b border-[#E6E2D8]">
                          <th className="w-[54px] py-1.5 px-2 font-medium whitespace-nowrap">期限</th>
                          <th className="py-1.5 px-2 font-medium">本文</th>
                          <th className="w-[48px] py-1.5 px-2 font-medium whitespace-nowrap">タグ</th>
                          <th className="w-[50px] py-1.5 px-2 text-center font-medium whitespace-nowrap">状態</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0ECE2]">
                        {demoTodoRows.slice(0, 3).map((row) => (
                          <tr
                            key={row.id}
                            className={justAddedId === row.id ? 'animate-row-add' : ''}
                          >
                            <td className="py-2 px-2 text-[#5D645E] whitespace-nowrap font-mono text-[10px]">
                              {row.dueDate ? formatShortDate(row.dueDate) : '—'}
                            </td>
                            <td className="py-2 px-2 text-[#1F2421] truncate">
                              {row.text}
                            </td>
                            <td className="py-2 px-2 text-[#555C57] truncate text-[10.5px]">
                              {row.tags.join(', ') || '—'}
                            </td>
                            <td className="py-2 px-2 text-center whitespace-nowrap">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                  row.completed
                                    ? 'bg-[#F2EFE9] text-[#5D645E]'
                                    : 'bg-[#EAF4EE] text-[#1D6F42]'
                                }`}
                              >
                                {row.completed ? '完了' : '未完了'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* (B-2) 共感セクション：日記が続かなかった人こそ、使ってみてほしい。 */}
        <section
          id="why-continue"
          className="scroll-mt-20 py-18 sm:py-24 px-4 sm:px-6 border-t border-[#DFD8C9]"
          style={{ backgroundColor: '#EFECE3' }}
        >
          <div className="max-w-6xl mx-auto">
            <div className="max-w-3xl mb-12 sm:mb-14">
              <p className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-[#1D6F42] uppercase mb-3">
                <span className="w-6 h-px bg-[#D49A5A]" aria-hidden="true" />
                WHY LOGPIA
              </p>
              <h2 className="font-serif-jp text-[26px] sm:text-[34px] lg:text-[38px] font-bold text-[#1F2421] tracking-[-0.02em] mb-4 leading-[1.35]">
                日記が続かなかった人こそ、
                <br className="sm:hidden" />
                使ってみてほしい。
              </h2>
              <p className="text-sm sm:text-base text-[#525853] leading-relaxed max-w-2xl">
                「きれいに書かなきゃ」「毎日埋めなきゃ」と思うほど、日記は重たくなります。Logpia は、三日坊主になりやすいハードルを最初から全部なくしました。
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-10 md:gap-8 lg:gap-12">
              {[
                {
                  num: '01',
                  problem: '「夜にまとめて長文で振り返るのが大変」',
                  title: 'その場で1行。思いついた瞬間に記録',
                  desc: '1日の終わりに思い出して書く必要はありません。気づいたことや感じたことを、その場で1行サッと残すだけで、あとから見返すと立派な日記になります。',
                },
                {
                  num: '02',
                  problem: '「毎日書けないと意味がない気がする」',
                  title: '少しずつログが積み重なるのを楽しむ',
                  desc: '毎日埋めなくても大丈夫。書きたい日だけでも、ひと言だけでも、残したぶんだけ自分の足あとが少しずつ積み重なっていくのを楽しめます。',
                },
                {
                  num: '03',
                  problem: '「専用アプリだと、いつか消えるのが不安」',
                  title: '自分のGoogleドライブにずっと残る',
                  desc: '書いた記録は最初からあなたのGoogleスプレッドシートへ。サービス終了や乗り換えに怯えず、安心して日々の言葉を残せます。',
                },
              ].map((item) => (
                <article
                  key={item.title}
                  className="pt-6 border-t-2 border-[#1F2421]/15 flex flex-col"
                >
                  <span
                    aria-hidden="true"
                    className="font-serif-brand text-[42px] sm:text-[50px] font-semibold leading-none tracking-[-0.03em] text-[#C48540] mb-5 select-none"
                  >
                    {item.num}
                  </span>
                  <p className="text-xs font-medium text-[#5D645E] border-l-2 border-[#D49A5A]/70 pl-2.5 mb-3 leading-snug">
                    {item.problem}
                  </p>
                  <h3 className="font-serif-jp text-lg sm:text-[19px] font-bold text-[#1F2421] mb-3 leading-[1.45]">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[#525853] leading-[1.85]">{item.desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* (C) 機能紹介セクション（Bentoグリッド） */}
        <section
          id="features"
          className="scroll-mt-20 py-18 sm:py-24 px-4 sm:px-6 border-t border-[#E6E0D3] bg-[#FAF9F5]"
        >
          <div className="max-w-6xl mx-auto">
            <div className="max-w-2xl mb-11">
              <p className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-[#1D6F42] uppercase mb-3">
                <span className="w-6 h-px bg-[#D49A5A]" aria-hidden="true" />
                FEATURES
              </p>
              <h2 className="font-serif-jp text-[26px] sm:text-[34px] lg:text-[38px] font-bold text-[#1F2421] tracking-[-0.02em] mb-3 leading-[1.35]">
                毎日つづく、シンプルで安心な日記帳。
              </h2>
              <p className="text-sm sm:text-base text-[#525853] leading-relaxed">
                開いてすぐ書ける手軽さと、自分のGoogleドライブに保存される安心感をひとつに。
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-6 gap-5">
              {/* カード1：カレンダー＆天気の気分ログ */}
              <div className="lg:col-span-4 bg-white rounded-[20px] p-6 border border-[#E6E2D8] shadow-[0_2px_12px_rgba(31,36,33,0.03)] flex flex-col justify-between gap-6">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EAF4EE] text-[#1D6F42] text-[11px] font-medium mb-3">
                    <CalendarIcon className="w-3.5 h-3.5" />
                    <span>カレンダー＆気分ログ</span>
                  </div>
                  <h3 className="text-lg font-bold text-[#1F2421] mb-1.5">
                    カレンダー＆天気の気分ログ
                  </h3>
                  <p className="text-sm text-[#555C57] leading-relaxed max-w-xl">
                    毎日の気分を5段階の天気アイコンで記録。月の記入率や気分のリズムがカレンダーでひと目でわかります。
                  </p>
                </div>

                <div className="bg-[#FAF9F5] rounded-2xl border border-[#EAE5DA] p-2.5 sm:p-3.5 space-y-2">
                  <DiaryCalendarCard
                    diary={sampleMonthDiary}
                    today={dates.today}
                    selectedDate={calSelectedDate}
                    viewYear={calViewYear}
                    viewMonth={calViewMonth}
                    onChangeMonth={(y, m) => {
                      setCalViewYear(y)
                      setCalViewMonth(m)
                      setEmptyCalDate(null)
                    }}
                    onSelectFilledDate={(iso) => {
                      setEmptyCalDate(null)
                      setCalSelectedDate((prev) => (prev === iso ? null : iso))
                    }}
                    onSelectEmptyDate={(iso) => {
                      setCalSelectedDate(null)
                      setEmptyCalDate((prev) => (prev === iso ? null : iso))
                    }}
                  />
                  {emptyCalDate && (
                    <div
                      role="status"
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#ECD9BE] bg-[#FBF3E8] px-3 py-2 text-xs text-[#7A5120]"
                    >
                      <span>{emptyCalDate} はまだ記録がありません。</span>
                      <button
                        type="button"
                        onClick={handleOpenGuest}
                        className="font-semibold text-[#1D6F42] hover:underline cursor-pointer"
                      >
                        お試し画面で書く →
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* カード2：日記もToDoも1タップ切替 */}
              <div className="lg:col-span-2 bg-white rounded-[20px] p-6 border border-[#E6E2D8] shadow-[0_2px_12px_rgba(31,36,33,0.03)] flex flex-col justify-between gap-5">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EAF4EE] text-[#1D6F42] text-[11px] font-medium mb-3">
                    <CheckCircle2Icon className="w-3.5 h-3.5" />
                    <span>1タップ切替</span>
                  </div>
                  <h3 className="text-lg font-bold text-[#1F2421] mb-1.5">
                    日記もToDoも1タップ切替
                  </h3>
                  <p className="text-sm text-[#555C57] leading-relaxed">
                    思いついたメモを日記にも、期限・優先度つきのToDoにも。後から変換もできます。
                  </p>
                </div>

                <div className="bg-[#FAF9F5] rounded-2xl border border-[#EAE5DA] p-3 space-y-2">
                  <div className="text-[11px] text-[#5D645E] px-1">
                    クリックして完了を試せます
                  </div>
                  {bentoTodos.map((todo) => (
                    <TodoRow
                      key={todo.id}
                      item={todo}
                      today={dates.today}
                      collapseOnComplete={false}
                      onToggleComplete={toggleBentoTodo}
                    />
                  ))}
                </div>
              </div>

              {/* カード3：保存先は、あなたのGoogleドライブ */}
              <div
                id="security"
                className="scroll-mt-20 lg:col-span-3 rounded-[20px] p-6 sm:p-7 flex flex-col justify-between gap-6 shadow-[0_8px_24px_rgba(29,111,66,0.16)]"
                style={{ backgroundColor: '#1D6F42', color: '#FFFFFF' }}
              >
                <div>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/20 text-white text-xs font-semibold mb-4">
                    <ShieldCheckIcon className="w-3.5 h-3.5" />
                    <span>自分のGoogleドライブ保存</span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight mb-2.5">
                    保存先は、あなたのGoogleドライブ
                  </h3>
                  <p className="text-sm text-[#E4F2EA] leading-relaxed">
                    開発者のサーバーに日記は保存しません。自分のシートだから、Excel出力もグラフ作成も、サービス終了を気にせずずっと自由です。
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl bg-white/12 border border-white/20 px-4 py-3.5">
                    <div className="text-sm font-bold text-white mb-0.5">
                      むずかしい設定はいりません
                    </div>
                    <div className="text-xs text-[#D8EDE1]">
                      最初のボタン1回で自動準備
                    </div>
                  </div>
                  <div className="rounded-xl bg-white/12 border border-white/20 px-4 py-3.5">
                    <div className="text-sm font-bold text-white mb-0.5">
                      他のファイルは一切見ません
                    </div>
                    <div className="text-xs text-[#D8EDE1]">
                      Logpia専用ファイルだけを使用
                    </div>
                  </div>
                </div>
              </div>

              {/* カード4：年別ファイル＆タブで自動整理 */}
              <div className="lg:col-span-3 bg-white rounded-[20px] p-6 sm:p-7 border border-[#E6E2D8] shadow-[0_2px_12px_rgba(31,36,33,0.03)] flex flex-col justify-between gap-5">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EAF4EE] text-[#1D6F42] text-[11px] font-medium mb-3">
                    <FolderOpenIcon className="w-3.5 h-3.5" />
                    <span>自動でスッキリ整理</span>
                  </div>
                  <h3 className="text-lg font-bold text-[#1F2421] mb-1.5">
                    日記は年別、ToDoは専用ファイルで自動整理
                  </h3>
                  <p className="text-sm text-[#555C57] leading-relaxed">
                    マイドライブの「Logpia」フォルダに、日記は「Logpia {dates.year}」の年別ファイル、ToDoは全期間共通の「Logpia ToDo」へ自動整理されます。
                  </p>
                </div>

                <div className="bg-[#FAF9F5] rounded-2xl border border-[#EAE5DA] p-4">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#555C57] mb-3">
                    <span className="inline-flex items-center gap-1 bg-white px-2.5 py-1 rounded-lg border border-[#EAE5DA]">
                      <FolderOpenIcon className="w-3.5 h-3.5 text-[#5D645E]" />
                      マイドライブ
                    </span>
                    <ChevronRightIcon className="w-3.5 h-3.5 text-[#7A7770]" />
                    <span className="inline-flex items-center gap-1 bg-white px-2.5 py-1 rounded-lg border border-[#EAE5DA]">
                      <FolderOpenIcon className="w-3.5 h-3.5 text-[#1D6F42]" />
                      Logpia
                    </span>
                  </div>

                  <div className="bg-white rounded-xl border border-[#EAE5DA] p-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EAF4EE] border border-[#CFE0D5] text-[#1D6F42] text-xs font-semibold">
                        <FileSpreadsheetIcon className="w-3.5 h-3.5" />
                        Logpia {dates.year}（日記）
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F2EFE9] border border-[#E6E2D8] text-[#555C57] text-xs font-medium">
                        <FileSpreadsheetIcon className="w-3.5 h-3.5" />
                        Logpia ToDo
                      </span>
                    </div>
                    <span className="text-[11px] text-[#5D645E]">年またぎも安心</span>
                  </div>
                </div>
              </div>

              {/* カード5：PC・iPhone・Androidで自動同期 */}
              <div className="lg:col-span-3 bg-white rounded-[20px] p-6 border border-[#E6E2D8] shadow-[0_2px_12px_rgba(31,36,33,0.03)] flex flex-col justify-between gap-5">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EAF4EE] text-[#1D6F42] text-[11px] font-medium mb-3">
                    <RefreshCwIcon className="w-3.5 h-3.5" />
                    <span>マルチデバイス同期</span>
                  </div>
                  <h3 className="text-lg font-bold text-[#1F2421] mb-1.5">
                    PC・iPhone・Androidで自動同期
                  </h3>
                  <p className="text-sm text-[#555C57] leading-relaxed">
                    ストアからのダウンロード不要で、ホーム画面に追加すればアプリ感覚で1タップ起動できます。外出先はスマホ、振り返りはPCでシームレスに使えます。
                  </p>
                </div>

                <div className="bg-[#FAF9F5] rounded-2xl border border-[#EAE5DA] p-4 flex items-center justify-around gap-3">
                  <div className="flex flex-col items-center gap-1.5">
                    <div className="w-12 h-12 rounded-xl bg-white border border-[#E6E2D8] flex items-center justify-center shadow-xs">
                      <LaptopIcon className="w-6 h-6 text-[#1F2421]" />
                    </div>
                    <span className="text-[11px] text-[#555C57] font-medium">
                      PCブラウザ
                    </span>
                  </div>

                  <div className="flex flex-col items-center gap-1.5">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAF4EE] border border-[#CFE0D5] text-[#1D6F42] text-[11px] font-semibold">
                      <RefreshCwIcon className="w-3.5 h-3.5" />
                      <span>同期済み</span>
                    </div>
                    <div className="w-20 h-px bg-[#CFE0D5]" />
                  </div>

                  <div className="flex flex-col items-center gap-1.5">
                    <div className="w-12 h-12 rounded-xl bg-white border border-[#E6E2D8] flex items-center justify-center shadow-xs">
                      <SmartphoneIcon className="w-6 h-6 text-[#1F2421]" />
                    </div>
                    <span className="text-[11px] text-[#555C57] font-medium text-center leading-tight">
                      スマホのホーム画面に追加OK
                      <span className="block text-[10px] font-normal text-[#5D645E]">
                        ダウンロード不要で1タップ起動
                      </span>
                    </span>
                  </div>
                </div>
              </div>

              {/* カード6：タグ検索＆フィルタですぐ見つかる */}
              <div className="lg:col-span-3 bg-white rounded-[20px] p-6 border border-[#E6E2D8] shadow-[0_2px_12px_rgba(31,36,33,0.03)] flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EAF4EE] text-[#1D6F42] text-[11px] font-medium">
                      <SearchIcon className="w-3.5 h-3.5" />
                      <span>かんたん絞り込み</span>
                    </div>
                    <span className="text-[10px] text-[#5D645E] bg-[#F2EFE9] px-2 py-0.5 rounded-full">
                      表示イメージ
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-[#1F2421] mb-1.5">
                    タグ検索＆フィルタですぐ見つかる
                  </h3>
                  <p className="text-sm text-[#555C57] leading-relaxed mb-4">
                    本文キーワード・タグ・気分アイコンで瞬時に絞り込み。書きたいときに迷わず開ける軽快な動作です。
                  </p>
                </div>

                <div className="bg-[#FAF9F5] rounded-xl border border-[#EAE5DA] p-3 space-y-2.5" aria-hidden="true">
                  <div className="bg-white rounded-lg border border-[#E6E2D8] px-3 py-1.5 flex items-center gap-2 text-xs text-[#5D645E]">
                    <SearchIcon className="w-3.5 h-3.5 text-[#5D645E]" />
                    <span>本文・タグで検索…</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2.5 py-1 rounded-full bg-[#EAF4EE] border border-[#CFE0D5] text-[#1D6F42] text-xs font-medium">
                      #仕事
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-white border border-[#E6E2D8] text-[#555C57] text-xs">
                      #学び
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#E6E2D8] text-[#1F2421] text-xs font-medium">
                      <MoodIcon level={4} size={14} active />
                      よい
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* (D) AI連携セクション */}
        <section
          id="ai-integration"
          className="scroll-mt-20 relative overflow-hidden py-20 sm:py-28 px-4 sm:px-6 text-[#FAF9F5]"
          style={{ backgroundColor: '#132118' }}
        >
          {/* ほのかなアンバーデスクライト光と方眼テクスチャ */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-28 right-[-8%] w-[520px] h-[520px] rounded-full opacity-25 blur-3xl"
            style={{ background: 'radial-gradient(circle, #D49A5A 0%, transparent 70%)' }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-32 left-[-10%] w-[460px] h-[460px] rounded-full opacity-20 blur-3xl"
            style={{ background: 'radial-gradient(circle, #1D6F42 0%, transparent 70%)' }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.06]"
            style={{
              backgroundImage:
                'linear-gradient(to right, #FAF9F5 1px, transparent 1px), linear-gradient(to bottom, #FAF9F5 1px, transparent 1px)',
              backgroundSize: '36px 36px',
            }}
          />

          <div className="relative max-w-6xl mx-auto">
            <div className="max-w-3xl mb-12">
              <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-[#EBC28B] mb-4">
                <span className="w-7 h-px bg-[#D49A5A]" aria-hidden="true" />
                <SparklesIcon className="w-3.5 h-3.5 text-[#D49A5A]" />
                <span>おまけの楽しみ方（使いたい方だけ）</span>
              </div>
              <h2 className="font-serif-jp text-[28px] sm:text-[38px] lg:text-[44px] font-bold tracking-[-0.025em] text-white leading-[1.3] mb-5">
                慣れてきたら、
                <span className="text-[#EBC28B]">AIに振り返り</span>を
                <br className="hidden sm:inline" />
                手伝ってもらうことも。
              </h2>
              <p className="text-sm sm:text-base text-[#CBD7D0] leading-[1.85] max-w-2xl">
                もちろん、普通に日記を書くだけでも十分です。もし使いたくなったら、普段のAIにシートを読み込むだけで「今月のよかったこと」などをまとめてもらえます。
              </p>
            </div>

            {/* 3ステップ図解フロー */}
            <div className="mb-10 pb-9 border-b border-white/12">
              <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 md:gap-2">
                {/* Step 01: Logpiaで日記を記録 */}
                <div className="flex-1 rounded-2xl bg-white/[0.04] border border-white/12 p-4 sm:p-5 flex flex-col items-center text-center">
                  <div
                    aria-hidden="true"
                    className="w-full max-w-[168px] h-[84px] rounded-xl bg-[#FAF9F5] border border-[#E6E2D8] p-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.28)] flex flex-col justify-between mb-4"
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-[#D49A5A]" />
                        <span className="w-8 h-1.5 rounded-full bg-[#DCD5C6]" />
                      </span>
                      <span className="w-3.5 h-3.5 rounded-full bg-[#EAF4EE] border border-[#CFE0D5]" />
                    </div>
                    <div className="space-y-1.5">
                      <div className="w-full h-1.5 rounded-full bg-[#2B332E]/20" />
                      <div className="w-3/4 h-1.5 rounded-full bg-[#2B332E]/15" />
                    </div>
                    <div className="flex justify-end">
                      <span className="inline-block w-10 h-3 rounded bg-[#1D6F42]" />
                    </div>
                  </div>
                  <div className="flex items-baseline justify-center gap-2">
                    <span className="font-serif-brand text-lg font-semibold text-[#EBC28B] leading-none">
                      01
                    </span>
                    <span className="text-sm font-semibold text-white">Logpiaで日記を記録</span>
                  </div>
                  <span className="text-[11px] text-[#AEBFB5] mt-1">
                    スマホ・PCからそのまま入力
                  </span>
                </div>

                {/* Arrow 1 -> 2 */}
                <div
                  aria-hidden="true"
                  className="flex md:flex-col items-center justify-center gap-1.5 py-1 md:py-0 md:px-2 shrink-0"
                >
                  <span className="text-[10px] font-medium tracking-wider text-[#EBC28B]">
                    自動保存
                  </span>
                  <div className="hidden md:flex items-center w-12">
                    <span className="flex-1 h-px border-t border-dashed border-[#D49A5A]/70" />
                    <ArrowRightIcon className="w-3.5 h-3.5 text-[#D49A5A] -ml-1 shrink-0" />
                  </div>
                  <svg
                    className="w-4 h-4 text-[#D49A5A] md:hidden"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M8 3v10M4.5 9.5 8 13l3.5-3.5" />
                  </svg>
                </div>

                {/* Step 02: Googleドライブに自動保存 */}
                <div className="flex-1 rounded-2xl bg-white/[0.04] border border-white/12 p-4 sm:p-5 flex flex-col items-center text-center">
                  <div
                    aria-hidden="true"
                    className="relative w-full max-w-[168px] h-[84px] flex items-center justify-center mb-4"
                  >
                    {/* 奥の ToDo ファイル */}
                    <div className="absolute right-1 top-1 w-[124px] h-[64px] rounded-lg bg-[#EAF4EE] border border-[#CFE0D5] opacity-85 p-2 flex flex-col gap-1.5">
                      <span className="w-12 h-1.5 rounded-full bg-[#1D6F42]/50" />
                      <div className="grid grid-cols-3 gap-1">
                        <span className="h-1.5 rounded bg-[#1D6F42]/15" />
                        <span className="h-1.5 rounded bg-[#1D6F42]/15 col-span-2" />
                      </div>
                    </div>
                    {/* 手前の日記ファイル */}
                    <div className="relative z-10 mr-4 mt-3 w-[134px] h-[66px] rounded-lg bg-[#FAF9F5] border border-[#CFE0D5] shadow-[0_8px_24px_rgba(0,0,0,0.3)] overflow-hidden flex flex-col">
                      <div className="bg-[#1D6F42] px-2 py-1 flex items-center gap-1.5">
                        <FileSpreadsheetIcon className="w-2.5 h-2.5 text-white shrink-0" />
                        <span className="text-[9px] font-semibold text-white leading-none truncate">
                          Logpia {dates.year}
                        </span>
                      </div>
                      <div className="p-1.5 grid grid-cols-4 gap-1 flex-1 items-center">
                        <span className="h-1.5 rounded bg-[#1D6F42]/25" />
                        <span className="h-1.5 rounded bg-[#2B332E]/20 col-span-2" />
                        <span className="h-1.5 rounded bg-[#D49A5A]/45" />
                        <span className="h-1.5 rounded bg-[#1D6F42]/25" />
                        <span className="h-1.5 rounded bg-[#2B332E]/15 col-span-2" />
                        <span className="h-1.5 rounded bg-[#D49A5A]/35" />
                      </div>
                    </div>
                  </div>
                  <div className="flex items-baseline justify-center gap-2">
                    <span className="font-serif-brand text-lg font-semibold text-[#EBC28B] leading-none">
                      02
                    </span>
                    <span className="text-sm font-semibold text-white">
                      Googleドライブに自動保存
                    </span>
                  </div>
                  <span className="text-[11px] text-[#AEBFB5] mt-1">
                    自分のドライブに整って保存
                  </span>
                </div>

                {/* Arrow 2 -> 3 */}
                <div
                  aria-hidden="true"
                  className="flex md:flex-col items-center justify-center gap-1.5 py-1 md:py-0 md:px-2 shrink-0"
                >
                  <span className="text-[10px] font-medium tracking-wider text-[#EBC28B]">
                    読み込む
                  </span>
                  <div className="hidden md:flex items-center w-12">
                    <span className="flex-1 h-px border-t border-dashed border-[#D49A5A]/70" />
                    <ArrowRightIcon className="w-3.5 h-3.5 text-[#D49A5A] -ml-1 shrink-0" />
                  </div>
                  <svg
                    className="w-4 h-4 text-[#D49A5A] md:hidden"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M8 3v10M4.5 9.5 8 13l3.5-3.5" />
                  </svg>
                </div>

                {/* Step 03: AIからシートを選ぶだけ */}
                <div className="flex-1 rounded-2xl bg-white/[0.04] border border-white/12 p-4 sm:p-5 flex flex-col items-center text-center">
                  <div
                    aria-hidden="true"
                    className="w-full max-w-[168px] h-[84px] rounded-xl bg-[#FAF9F5] border border-[#ECD9BE] p-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.28)] flex flex-col justify-between mb-4"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="w-5 h-5 rounded-full bg-[#FBF3E8] border border-[#ECD9BE] flex items-center justify-center shrink-0">
                        <SparklesIcon className="w-3 h-3 text-[#C48540]" />
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-[#EAF4EE] border border-[#CFE0D5] text-[8px] font-semibold text-[#1D6F42] leading-none">
                        シート参照
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      <div className="w-full h-1.5 rounded-full bg-[#1D6F42]/25" />
                      <div className="w-5/6 h-1.5 rounded-full bg-[#2B332E]/18" />
                      <div className="w-2/3 h-1.5 rounded-full bg-[#D49A5A]/40" />
                    </div>
                  </div>
                  <div className="flex items-baseline justify-center gap-2">
                    <span className="font-serif-brand text-lg font-semibold text-[#EBC28B] leading-none">
                      03
                    </span>
                    <span className="text-sm font-semibold text-white">AIからシートを選ぶだけ</span>
                  </div>
                  <span className="text-[11px] text-[#AEBFB5] mt-1">
                    Gemini・Claude等で振り返り
                  </span>
                </div>
              </div>
              <p className="text-xs text-[#AEBFB5] mt-5">
                ※ドライブ連携がないプランでも、アプリ内の「AI用にコピー」ボタンでそのまま貼り付けできます
              </p>
            </div>

            {/* 対応AIバッジ */}
            <div className="flex flex-wrap items-center gap-2.5 mb-10">
              <span className="text-[11px] font-medium tracking-wider text-[#AEBFB5] mr-1">
                活用できるAIの例：
              </span>
              {['Gemini', 'Gemini notebook', 'ChatGPT', 'Claude', 'Muse'].map((ai) => (
                <span
                  key={ai}
                  className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.06] border border-white/15 text-xs font-medium text-[#EEF4F0]"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#EBC28B]" aria-hidden="true" />
                  {ai}
                </span>
              ))}
            </div>

            {/* シナリオ切替（左：ダークタブ / 右：浮かび上がる紙レポート） */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch mb-8">
              <div
                role="tablist"
                aria-label="AI振り返り例"
                className="lg:col-span-5 flex flex-col justify-center divide-y divide-white/12 border-y border-white/12"
              >
                {AI_SCENARIOS.map((item, idx) => {
                  const isActive = item.id === activeAiId
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveAiId(item.id)}
                      className={`group text-left py-5 pl-5 pr-4 transition-all cursor-pointer relative ${
                        isActive ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute left-0 top-0 bottom-0 w-1 transition-colors ${
                          isActive ? 'bg-[#D49A5A]' : 'bg-transparent group-hover:bg-white/20'
                        }`}
                      />
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-baseline gap-2.5 min-w-0">
                          <span
                            className={`font-serif-brand text-xs tracking-wider ${
                              isActive ? 'text-[#EBC28B]' : 'text-[#8FA397]'
                            }`}
                          >
                            0{idx + 1}
                          </span>
                          <span
                            className={`font-serif-jp text-[16px] sm:text-[17px] font-bold transition-colors ${
                              isActive ? 'text-white' : 'text-[#CFDAD3]'
                            }`}
                          >
                            {item.title}
                          </span>
                        </div>
                        <span
                          className={`text-[11px] px-2.5 py-0.5 rounded-full font-medium shrink-0 ${
                            isActive
                              ? 'bg-[#D49A5A]/20 text-[#F3D3A6] border border-[#D49A5A]/45'
                              : 'bg-white/[0.06] text-[#AEBFB5] border border-white/10'
                          }`}
                        >
                          {item.aiName}
                        </span>
                      </div>
                      <p
                        className={`text-xs leading-relaxed pl-6 ${
                          isActive ? 'text-[#DCE5E0]' : 'text-[#9FB2A7]'
                        }`}
                      >
                        {item.subtitle}
                      </p>
                    </button>
                  )
                })}
              </div>

              <div
                role="tabpanel"
                aria-live="polite"
                className="lg:col-span-7 bg-[#FAF9F5] text-[#1F2421] rounded-[24px] p-5 sm:p-7 shadow-[0_24px_60px_rgba(0,0,0,0.38)] border border-[#EAE5DA] flex flex-col justify-between"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-6 border-b border-[#E4DEC9]">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-white border border-[#E2DCCB] text-xs font-medium text-[#1F2421]">
                      <FileSpreadsheetIcon className="w-3.5 h-3.5 text-[#1D6F42]" />
                      <span>Logpia {dates.year}・Logpia ToDo を参照中</span>
                    </div>
                    <span className="text-[11px] font-semibold text-[#1D6F42] bg-[#EAF4EE] border border-[#CFE0D5] px-2.5 py-0.5 rounded-full">
                      {activeScenario.aiName} の返答イメージ
                    </span>
                  </div>

                  <div
                    key={`prompt-${activeScenario.id}`}
                    className="flex justify-end mb-5 animate-fade-slide"
                  >
                    <div className="bg-[#1D6F42] text-white font-medium px-4 py-2.5 rounded-2xl rounded-tr-sm text-sm max-w-[85%] shadow-xs">
                      「{activeScenario.prompt}」
                    </div>
                  </div>

                  <div
                    key={`resp-${activeScenario.id}`}
                    className="flex items-start gap-3 animate-fade-slide"
                  >
                    <div className="w-9 h-9 rounded-full bg-[#FBF3E8] border border-[#ECD9BE] flex items-center justify-center shrink-0 mt-0.5">
                      <SparklesIcon className="w-4 h-4 text-[#C48540]" />
                    </div>
                    <div className="flex-1 bg-white border border-[#E6E2D8] rounded-2xl rounded-tl-sm p-4 sm:p-5 shadow-2xs">
                      <p className="text-sm sm:text-[15px] text-[#1F2421] leading-[1.75] mb-4">
                        {activeScenario.responseLead}
                      </p>
                      <div className="bg-[#FAF9F5] border border-[#EAE5DA] rounded-xl p-3.5 space-y-2.5">
                        {activeScenario.highlights.map((hl) => (
                          <div
                            key={hl}
                            className="flex items-start gap-2.5 text-xs sm:text-sm text-[#1F2421]"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-[#1D6F42] mt-2 shrink-0" />
                            <span>{hl}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-6 pt-3.5 border-t border-[#E4DEC9] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5D645E]">
                  <span>
                    ※<span className="lg:hidden">上</span>
                    <span className="hidden lg:inline">左</span>の項目をクリックすると返答例が切り替わります
                  </span>
                  <span className="text-[#1D6F42] font-semibold">
                    スプレッドシート形式だからAIが正確に読める
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white/[0.06] border border-white/15 rounded-2xl px-5 sm:px-6 py-5 sm:py-6">
              <div className="flex flex-wrap items-center gap-2.5 mb-3">
                <span className="inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#D49A5A]/20 border border-[#D49A5A]/45 text-[#F3D3A6] shrink-0">
                  さらに一歩先へ
                </span>
                <h3 className="font-serif-jp text-base sm:text-lg font-bold text-white leading-snug">
                  AIエージェントに毎週の振り返りをおまかせ
                </h3>
              </div>
              <div className="pt-3.5 border-t border-white/12 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <p className="max-w-2xl text-xs sm:text-sm text-[#CBD7D0] leading-relaxed">
                  Geminiや対応AIエージェントからGoogleドライブを接続すれば、わざわざ開きに行かなくても、日曜夜の振り返りや優先タスクの提案まで自動で。※ユーザーご自身でAI連携設定を行ってください。Logpiaが自動でAIへデータを送ることはありません。
                </p>
                <div className="flex flex-wrap gap-2 lg:justify-end shrink-0">
                  {[
                    '毎週の振り返りを自動で',
                    '未完了ToDoの優先順を提案',
                    '気分の変化をまとめて見直し',
                  ].map((chip) => (
                    <span
                      key={chip}
                      className="px-3 py-1.5 rounded-full bg-[#1D6F42]/50 border border-[#3C8E5F]/50 text-xs font-medium text-[#E4F2EA]"
                    >
                      {chip}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* (D-2) よくある質問（FAQ）アコーディオン */}
        <section id="faq" className="scroll-mt-20 py-18 sm:py-24 px-4 sm:px-6 bg-[#FAF9F5]">
          <div className="max-w-3xl mx-auto">
            <div className="text-center mb-12">
              <p className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-[#1D6F42] uppercase mb-3">
                <span className="w-6 h-px bg-[#D49A5A]" aria-hidden="true" />
                FAQ
                <span className="w-6 h-px bg-[#D49A5A]" aria-hidden="true" />
              </p>
              <h2 className="font-serif-jp text-[26px] sm:text-[34px] font-bold text-[#1F2421] tracking-[-0.02em] mb-3">
                よくある質問
              </h2>
              <p className="text-sm sm:text-base text-[#525853]">
                データ管理や権限、スマホでの使い方など、気になる点をまとめました。
              </p>
            </div>

            <div className="border-t border-[#DCD5C6]">
              {faqItems.map((item, index) => {
                const isOpen = openFaqIndex === index
                const panelId = `faq-panel-${index}`
                return (
                  <div
                    key={item.q}
                    className={`border-b border-[#DCD5C6] transition-colors ${
                      isOpen ? 'bg-white/60 px-3 sm:px-4 -mx-3 sm:-mx-4 rounded-xl border-b-transparent my-1' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(isOpen ? -1 : index)}
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      className="w-full py-5 sm:py-5.5 text-left flex items-center justify-between gap-4 cursor-pointer"
                    >
                      <span
                        className={`font-serif-jp text-[15px] sm:text-[17px] font-bold leading-snug transition-colors ${
                          isOpen ? 'text-[#1D6F42]' : 'text-[#1F2421]'
                        }`}
                      >
                        {item.q}
                      </span>
                      <ChevronDownIcon
                        className={`w-5 h-5 shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-[#1D6F42]' : 'text-[#5D645E]'
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div id={panelId} className="pb-5 pt-0 animate-fade-slide">
                        <div className="pt-2 text-sm text-[#525853] leading-[1.85]">
                          {item.a}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        {/* (E) クロージングCTA */}
        <section
          className="py-20 sm:py-26 px-4 sm:px-6 text-white"
          style={{ backgroundColor: '#1D6F42' }}
        >
          <div className="max-w-3xl mx-auto text-center">
            <div className="inline-flex items-center justify-center p-2 rounded-2xl bg-[#FAF9F5] shadow-md mb-6">
              <BrandMark size={44} />
            </div>
            <h2 className="font-serif-jp text-[26px] sm:text-[36px] lg:text-[40px] font-bold text-white tracking-[-0.02em] leading-[1.38] mb-4">
              今日から、あなたの
              <span className="whitespace-nowrap">Googleドライブに</span>
              <br className="hidden sm:inline" />
              いちばん続く日記帳を。
            </h2>
            <p className="text-sm sm:text-base text-[#E2F0E8] mb-8 max-w-2xl mx-auto leading-relaxed">
              まずはログインなしでお試しもOK。気に入ったらGoogle連携でそのまま引き継げます。
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleOpenApp}
                className="w-full sm:w-auto inline-flex min-h-[50px] items-center justify-center gap-2.5 px-7 py-3.5 rounded-xl bg-[#FAF9F5] hover:bg-white text-[#1D6F42] font-semibold text-sm sm:text-base transition-colors shadow-sm cursor-pointer"
              >
                {!isReturning && (
                  <span className="bg-white rounded-full p-1 flex items-center justify-center shadow-2xs">
                    <GoogleGIcon className="w-3.5 h-3.5" />
                  </span>
                )}
                <span>{primaryCtaLabel}</span>
              </button>
              <button
                type="button"
                onClick={handleOpenGuest}
                className="w-full sm:w-auto inline-flex min-h-[50px] items-center justify-center px-6 py-3.5 rounded-xl bg-transparent hover:bg-white/10 text-white border border-white/45 font-medium text-sm sm:text-base transition-colors cursor-pointer"
              >
                お試し画面を見てみる
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* フッター */}
      <footer className="border-t border-[#EAE5DA] bg-[#FAF9F5] py-8 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#555C57]">
          <div className="flex items-center gap-2">
            <BrandMark size={24} />
            <span className="font-serif-brand text-sm font-semibold text-[#1F2421]">
              Logpia
            </span>
            <span className="text-[#5D645E]">© {dates.year} Hidapia Studio</span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => onNavigate('/privacy')}
              className="hover:text-[#1F2421] transition-colors cursor-pointer"
            >
              プライバシーポリシー
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/terms')}
              className="hover:text-[#1F2421] transition-colors cursor-pointer"
            >
              利用規約
            </button>
            <button
              type="button"
              onClick={handleOpenApp}
              className="text-[#1D6F42] font-medium hover:underline cursor-pointer"
            >
              日記画面を開く
            </button>
          </div>
        </div>
      </footer>
    </div>
  )
}
