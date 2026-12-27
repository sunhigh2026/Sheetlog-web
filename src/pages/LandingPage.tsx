import { useEffect, useMemo, useRef, useState } from 'react'
import type { AppRoute } from '../hooks/usePathname'
import { hasLocalUserData, loadGuestMode, loadWasConnected } from '../services/storage'
import { fetchAuthMe, hasAuthHintCookie } from '../services/syncApi'
import { addDays, formatShortDate, getTodayDateString, parseDateParts } from '../utils/date'
import './LandingPage.css'

interface LandingPageProps {
  onNavigate: (route: AppRoute) => void
}

type DemoMode = 'diary' | 'todo'
type DemoMood = 'つらい' | 'いまいち' | 'ふつう' | 'よい' | '最高'
type DemoPriority = '高' | '中' | '低'

interface DemoSheetRow {
  rowNum: number
  time: string
  mode: DemoMode
  body: string
  moodOrStatus: string
  due: string
  priority: DemoPriority | null
  isNew?: boolean
}

function buildInitialSheetRows(today: string): DemoSheetRow[] {
  const shortToday = formatShortDate(today)
  return [
    {
      rowNum: 2,
      time: `${shortToday} 09:10`,
      mode: 'diary',
      body: '朝の散歩が気持ちよくて頭が冴えた',
      moodOrStatus: 'よい',
      due: '',
      priority: null,
    },
    {
      rowNum: 3,
      time: `${shortToday} 11:25`,
      mode: 'todo',
      body: '年賀状の印刷を済ませる',
      moodOrStatus: '未完了',
      due: today,
      priority: '高',
    },
    {
      rowNum: 4,
      time: `${shortToday} 13:05`,
      mode: 'todo',
      body: '図書館の本を返す',
      moodOrStatus: '未完了',
      due: addDays(today, 2),
      priority: '中',
    },
  ]
}

const DEMO_MOODS: DemoMood[] = ['つらい', 'いまいち', 'ふつう', 'よい', '最高']

const CAL_EMPTY_OFFSETS = new Set([-3, -10])
const CAL_AMBER_OFFSETS = new Set([-6, -11])

function formatNowShort(): string {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const h = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${m}/${day} ${h}:${min}`
}

function priorityPillClass(prio: DemoPriority): string {
  if (prio === '高') return 'prio-h'
  if (prio === '中') return 'prio-m'
  return 'prio-l'
}

export function LandingPage({ onNavigate }: LandingPageProps) {
  const [isReturning, setIsReturning] = useState<boolean>(
    () =>
      hasLocalUserData() || loadGuestMode() || loadWasConnected() || hasAuthHintCookie(),
  )

  const demoDates = useMemo(() => {
    const today = getTodayDateString()
    const tomorrow = addDays(today, 1)
    const threeDaysLater = addDays(today, 3)
    const { year, month } = parseDateParts(today)
    const calendarCells = Array.from({ length: 14 }, (_, idx) => {
      const offset = idx - 13
      const iso = addDays(today, offset)
      const { day } = parseDateParts(iso)
      const isToday = offset === 0
      const filledAmber = !isToday && CAL_AMBER_OFFSETS.has(offset)
      const filled = !isToday && !filledAmber && !CAL_EMPTY_OFFSETS.has(offset)
      return { iso, day, isToday, filled, filledAmber }
    })
    return {
      today,
      tomorrow,
      threeDaysLater,
      year,
      month,
      calendarCells,
      sampleTodos: [
        {
          title: '確定申告の領収書をまとめる',
          due: formatShortDate(threeDaysLater),
          dueOrder: 3,
          prio: '高' as const,
          prioOrder: 1,
          cls: 'p-high',
          pill: 'prio-h',
        },
        {
          title: '年賀状をポストへ投函',
          due: '今日',
          dueOrder: 1,
          prio: '中' as const,
          prioOrder: 2,
          cls: 'p-mid',
          pill: 'prio-m',
        },
        {
          title: '図書館の本を返す',
          due: '明日',
          dueOrder: 2,
          prio: '低' as const,
          prioOrder: 3,
          cls: 'p-low',
          pill: 'prio-l',
        },
      ],
    }
  }, [])

  // Live Demo state
  const [demoMode, setDemoMode] = useState<DemoMode>('diary')
  const [demoMood, setDemoMood] = useState<DemoMood>('よい')
  const [demoInput, setDemoInput] = useState('カフェで30分集中したら企画書が最後まで書けた！')
  const [demoDue, setDemoDue] = useState(() => demoDates.tomorrow)
  const [demoPrio, setDemoPrio] = useState<DemoPriority>('高')
  const [sheetRows, setSheetRows] = useState<DemoSheetRow[]>(() =>
    buildInitialSheetRows(demoDates.today),
  )
  const [nextRowNum, setNextRowNum] = useState(5)
  const [syncBadgeText, setSyncBadgeText] = useState('● 自動同期 ON')
  const demoInputRef = useRef<HTMLTextAreaElement | null>(null)
  const syncBadgeTimerRef = useRef<number | null>(null)

  // Bento Interactive ToDo Sort Widget state
  const [widgetSort, setWidgetSort] = useState<'due' | 'prio'>('due')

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

  useEffect(() => {
    return () => {
      if (syncBadgeTimerRef.current !== null) {
        window.clearTimeout(syncBadgeTimerRef.current)
      }
    }
  }, [])

  const sortedWidgetTodos = useMemo(
    () =>
      [...demoDates.sampleTodos].sort((a, b) =>
        widgetSort === 'due' ? a.dueOrder - b.dueOrder : a.prioOrder - b.prioOrder,
      ),
    [demoDates.sampleTodos, widgetSort],
  )

  const handleDemoSubmit = () => {
    const text = demoInput.trim()
    if (!text) {
      demoInputRef.current?.focus()
      return
    }

    const row: DemoSheetRow = {
      rowNum: nextRowNum,
      time: formatNowShort(),
      mode: demoMode,
      body: text,
      moodOrStatus: demoMode === 'diary' ? demoMood : '未完了',
      due: demoMode === 'todo' ? demoDue : '',
      priority: demoMode === 'todo' ? demoPrio : null,
      isNew: true,
    }

    setSheetRows((prev) => [...prev, row].slice(-6))
    setNextRowNum((n) => n + 1)
    setDemoInput('')
    setSyncBadgeText('✓ 1行追記しました')

    if (syncBadgeTimerRef.current !== null) {
      window.clearTimeout(syncBadgeTimerRef.current)
    }
    syncBadgeTimerRef.current = window.setTimeout(() => {
      setSyncBadgeText('● 自動同期 ON')
      syncBadgeTimerRef.current = null
    }, 1600)
  }

  const handleQuickSample = (mode: DemoMode, text: string) => {
    setDemoMode(mode)
    setDemoInput(text)
    demoInputRef.current?.focus()
  }

  const go = (route: AppRoute) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault()
    onNavigate(route)
  }

  return (
    <div className="sl-lp">
      {/* Header */}
      <header className="header">
        <div className="container header-inner">
          <a href="/" onClick={go('/')} className="brand">
            <span className="brand-mark" aria-hidden="true">
              <svg
                width="18"
                height="18"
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
            <span>SheetLog</span>
          </a>

          <nav className="nav" aria-label="ナビゲーション">
            <a href="#features">機能</a>
            <a href="#ai">AI連携</a>
            <a href="#faq">FAQ</a>
          </nav>

          <a href="/app" onClick={go('/app')} className="btn btn-sm">
            {isReturning ? '記録を続ける →' : '無料で始める →'}
          </a>
        </div>
      </header>

      <main>
        {/* Hero + Live Demo */}
        <section className="hero">
          <div className="container">
            <div className="hero-top">
              <div className="hero-tag">
                <span className="pulse" aria-hidden="true" />
                <span>日記が続かない人へ・Googleスプレッドシート自動連携</span>
              </div>

              <h1>
                その場で1行、<span className="hl">そのままToDo。</span>
                <br />
                自分のスプレッドシートに自動保存。
              </h1>
              <p className="hero-lead">
                夜にまとめて振り返らなくていい。起こったことをその場でメモして、やりたいことはワンタップでToDoへ。
              </p>

              <div className="hero-cta-row">
                <a href="/app" onClick={go('/app')} className="btn btn-green">
                  <span>{isReturning ? '記録を続ける' : '無料で始める'}</span>
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <line x1="5" y1="12" x2="19" y2="12" />
                    <polyline points="12 5 19 12 12 19" />
                  </svg>
                </a>
              </div>

              <div className="hero-checks">
                <span>✓ 基本無料・広告なし</span>
                <span>✓ GAS・フォーム設定ゼロ</span>
                <span>✓ PC・iPhone・Android同期</span>
              </div>
            </div>

            {/* Live Interactive Sync Demo */}
            <div className="demo-shell" aria-label="SheetLog 動作デモ">
              <div className="demo-banner">
                <div className="demo-banner-left">
                  <span className="demo-badge">LIVE DEMO</span>
                  <span>左で「記録する」を押すと、右のスプレッドシートに実際に行が増えます</span>
                </div>
                <span style={{ opacity: 0.75 }}>設定ゼロで自動追記</span>
              </div>

              <div className="demo-grid">
                {/* Left: Mini App Input */}
                <div className="demo-left">
                  <div className="demo-seg" role="tablist" aria-label="デモ入力モード">
                    <button
                      type="button"
                      className={demoMode === 'diary' ? 'active' : ''}
                      role="tab"
                      aria-selected={demoMode === 'diary'}
                      onClick={() => setDemoMode('diary')}
                    >
                      日記
                    </button>
                    <button
                      type="button"
                      className={demoMode === 'todo' ? 'active' : ''}
                      role="tab"
                      aria-selected={demoMode === 'todo'}
                      onClick={() => setDemoMode('todo')}
                    >
                      ToDo
                    </button>
                  </div>

                  <textarea
                    ref={demoInputRef}
                    className="demo-input"
                    value={demoInput}
                    onChange={(e) => setDemoInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (
                        (e.metaKey || e.ctrlKey) &&
                        e.key === 'Enter' &&
                        !e.nativeEvent.isComposing &&
                        e.keyCode !== 229
                      ) {
                        e.preventDefault()
                        handleDemoSubmit()
                      }
                    }}
                    placeholder={
                      demoMode === 'todo'
                        ? 'やることをひとこと…'
                        : 'いま起こったことをひとこと…'
                    }
                    aria-label="デモ入力欄"
                  />

                  <div className="demo-quick-chips" aria-label="入力サンプル">
                    <button
                      type="button"
                      className="quick-chip"
                      onClick={() =>
                        handleQuickSample(
                          'diary',
                          '駅前のパン屋で焼きたてクロワッサン購入。最高。',
                        )
                      }
                    >
                      + 日記例
                    </button>
                    <button
                      type="button"
                      className="quick-chip"
                      onClick={() =>
                        handleQuickSample('todo', '歯医者の予約を電話で入れる')
                      }
                    >
                      + ToDo例
                    </button>
                  </div>

                  {demoMode === 'diary' ? (
                    <div className="demo-row">
                      <div className="mood-picker" role="group" aria-label="気分">
                        {DEMO_MOODS.map((m) => (
                          <button
                            key={m}
                            type="button"
                            aria-pressed={demoMood === m}
                            className={`mood-btn ${demoMood === m ? 'active' : ''}`}
                            onClick={() => setDemoMood(m)}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="todo-opts">
                      <select
                        className="opt-select"
                        aria-label="期限"
                        value={demoDue}
                        onChange={(e) => setDemoDue(e.target.value)}
                      >
                        <option value={demoDates.tomorrow}>
                          期限：明日 ({formatShortDate(demoDates.tomorrow)})
                        </option>
                        <option value={demoDates.today}>
                          期限：今日 ({formatShortDate(demoDates.today)})
                        </option>
                        <option value={demoDates.threeDaysLater}>
                          期限：3日後 ({formatShortDate(demoDates.threeDaysLater)})
                        </option>
                        <option value="">期限なし</option>
                      </select>
                      <select
                        className="opt-select"
                        aria-label="優先度"
                        value={demoPrio}
                        onChange={(e) => setDemoPrio(e.target.value as DemoPriority)}
                      >
                        <option value="高">優先度：高</option>
                        <option value="中">優先度：中</option>
                        <option value="低">優先度：低</option>
                      </select>
                    </div>
                  )}

                  <button type="button" className="demo-submit" onClick={handleDemoSubmit}>
                    <span>スプレッドシートへ記録する</span>
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      aria-hidden="true"
                    >
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </button>
                </div>

                {/* Right: Google Sheets Mirror */}
                <div className="demo-right">
                  <div className="sheet-bar">
                    <div className="sheet-title">
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="#0F9D58"
                        strokeWidth="2.2"
                        aria-hidden="true"
                      >
                        <rect x="3" y="3" width="18" height="18" rx="2" />
                        <line x1="3" y1="9" x2="21" y2="9" />
                        <line x1="9" y1="3" x2="9" y2="21" />
                      </svg>
                      <span>マイドライブ / SheetLog / SheetLog {demoDates.year}</span>
                    </div>
                    <span className="sheet-sync-pill">{syncBadgeText}</span>
                  </div>

                  <div className="sheet-table-wrap">
                    <table className="sheet-table">
                      <thead>
                        <tr>
                          <th aria-label="行番号" />
                          <th>
                            <span className="col-letter">B</span>日時
                          </th>
                          <th>
                            <span className="col-letter">C</span>種別
                          </th>
                          <th>
                            <span className="col-letter">D</span>本文
                          </th>
                          <th>
                            <span className="col-letter">F</span>気分/状態
                          </th>
                          <th>
                            <span className="col-letter">G</span>期限
                          </th>
                          <th>
                            <span className="col-letter">H</span>優先
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {sheetRows.map((row) => (
                          <tr key={row.rowNum} className={row.isNew ? 'new-row' : undefined}>
                            <td className="row-num">{row.rowNum}</td>
                            <td className="mono">{row.time}</td>
                            <td>
                              <span
                                className={`type-pill ${
                                  row.mode === 'diary' ? 'type-diary' : 'type-todo'
                                }`}
                              >
                                {row.mode === 'diary' ? '日記' : 'ToDo'}
                              </span>
                            </td>
                            <td>{row.body}</td>
                            <td>{row.moodOrStatus}</td>
                            <td className="mono">{row.due || '—'}</td>
                            <td>
                              {row.priority ? (
                                <span
                                  className={`prio-pill ${priorityPillClass(row.priority)}`}
                                >
                                  {row.priority}
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Bento Features */}
        <section id="features">
          <div className="container">
            <div className="sec-head">
              <h2>続く仕組みと、使える機能。</h2>
              <p>日記アプリとタスク管理を行き来せず、1画面で完結します。</p>
            </div>

            <div className="bento">
              {/* Card 1: Instant capture */}
              <article className="b-card span-7">
                <div>
                  <span className="b-kicker">3秒入力</span>
                  <h3>1日を振り返らず、起きた瞬間にメモ</h3>
                  <p>
                    長文はいりません。思いついたひとことを残し、やるべきことが出たら同じ画面でToDoへ切替。
                  </p>
                </div>
                <div className="flow-visual">
                  <div className="flow-chip">
                    <div className="t">08:40 · 日記</div>
                    <strong>通勤中にアイデア</strong>
                    <span style={{ color: 'var(--ink-muted)' }}>その場で1行メモ</span>
                  </div>
                  <div className="flow-chip">
                    <div className="t">12:15 · ToDo</div>
                    <strong>本を注文する</strong>
                    <span style={{ color: 'var(--ink-muted)' }}>ワンタップでタスク化</span>
                  </div>
                  <div className="flow-chip">
                    <div className="t">21:30 · 日記</div>
                    <strong>映画が面白かった</strong>
                    <span style={{ color: 'var(--ink-muted)' }}>断片が1日の記録に</span>
                  </div>
                </div>
              </article>

              {/* Card 2: Ownership Green Card */}
              <article className="b-card span-5 green-card">
                <div>
                  <span className="b-kicker">100% 自分のデータ</span>
                  <h3>保存先は、あなたのGoogleドライブ</h3>
                  <p>
                    開発者のサーバーに日記は保存しません。自分のシートだから、Excel出力もグラフ作成も自由。
                  </p>
                </div>
                <div className="green-specs">
                  <div className="green-spec">
                    GAS・設定不要
                    <small>連携ボタン1回で自動生成</small>
                  </div>
                  <div className="green-spec">
                    最小権限 drive.file
                    <small>専用シートのみアクセス</small>
                  </div>
                </div>
              </article>

              {/* Card 3: Interactive ToDo Sort */}
              <article className="b-card span-7">
                <div>
                  <span className="b-kicker">ToDo管理</span>
                  <h3>期限順・優先度順（高/中/低）で1タップ並び替え</h3>
                  <p>未完了と完了済みをすっきり分離。日記からToDoへの変換や編集もワンタップ。</p>
                </div>
                <div className="todo-widget">
                  <div className="todo-w-bar">
                    <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--ink-sub)' }}>
                      並び替えを試す：
                    </span>
                    <div className="sort-pills">
                      <button
                        type="button"
                        aria-pressed={widgetSort === 'due'}
                        className={`sort-pill ${widgetSort === 'due' ? 'active' : ''}`}
                        onClick={() => setWidgetSort('due')}
                      >
                        期限順
                      </button>
                      <button
                        type="button"
                        aria-pressed={widgetSort === 'prio'}
                        className={`sort-pill ${widgetSort === 'prio' ? 'active' : ''}`}
                        onClick={() => setWidgetSort('prio')}
                      >
                        優先度順
                      </button>
                    </div>
                  </div>
                  <div className="w-todo-list">
                    {sortedWidgetTodos.map((t) => (
                      <div key={t.title} className={`w-todo-item ${t.cls}`}>
                        <span>{t.title}</span>
                        <span className="w-todo-meta">
                          <span
                            className="mono"
                            style={
                              t.due === '今日'
                                ? { color: '#E11D48', fontWeight: 700 }
                                : undefined
                            }
                          >
                            {t.due}
                          </span>
                          <span className={`prio-pill ${t.pill}`}>{t.prio}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </article>

              {/* Card 4: Calendar */}
              <article className="b-card span-5">
                <div>
                  <span className="b-kicker">月間カレンダー</span>
                  <h3>気分と記入率がひと目でわかる</h3>
                  <p>書いた日がカレンダーに点灯。未記入の日をタップすれば、そのまま追記できます。</p>
                </div>
                <div className="cal-widget">
                  <div className="cal-top">
                    <span>
                      {demoDates.year}年 {demoDates.month}月
                    </span>
                    <span style={{ color: 'var(--green-dark)' }}>記入率 78%</span>
                  </div>
                  <div className="cal-bar-track">
                    <div className="cal-bar-fill" />
                  </div>
                  <div className="cal-grid" aria-hidden="true">
                    {demoDates.calendarCells.map((cell) => {
                      const cls = cell.isToday
                        ? 'cal-cell today'
                        : cell.filledAmber
                          ? 'cal-cell filled-amber'
                          : cell.filled
                            ? 'cal-cell filled'
                            : 'cal-cell'
                      return (
                        <div key={cell.iso} className={cls}>
                          {cell.day}
                          {(cell.filled || cell.filledAmber) && <span className="cal-dot" />}
                        </div>
                      )
                    })}
                  </div>
                </div>
              </article>

              {/* Card 5: Multi-device */}
              <article
                className="b-card span-12"
                style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}
              >
                <div style={{ maxWidth: 520 }}>
                  <span className="b-kicker">マルチデバイス同期</span>
                  <h3>PCは見開き2画面、スマホはホーム画面から1タップ</h3>
                  <p>
                    同じGoogleアカウントで連携すれば、PC・iPhone・Androidのどこで書いても自動同期。オフライン時は端末へ保存し、復帰後に送信します。
                  </p>
                </div>
                <div className="device-pills">
                  <span className="dev-pill">💻 PC見開きレイアウト（Ctrl+Enter記録）</span>
                  <span className="dev-pill">📱 iPhone / Android ホーム画面追加（PWA）</span>
                  <span className="dev-pill">🔄 タブ復帰で自動同期</span>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* AI Direct Section (High Contrast Dark) */}
        <section id="ai" className="ai-section">
          <div className="container">
            <div className="sec-head">
              <h2>
                コピペ不要。
                <br />
                いつものAIがスプレッドシートを直接読む。
              </h2>
              <p>
                Googleドライブに自動保存されるから、使っているAIからシートを選ぶだけで振り返り完了。
              </p>
            </div>

            <div className="ai-logos">
              <span className="ai-logo-pill">
                <span className="dot" />
                Gemini
              </span>
              <span className="ai-logo-pill">
                <span className="dot" />
                NotebookLM
              </span>
              <span className="ai-logo-pill">
                <span className="dot" />
                ChatGPT
              </span>
              <span className="ai-logo-pill">
                <span className="dot" />
                Claude
              </span>
              <span className="ai-logo-pill">
                <span className="dot" />
                Meta Muse
              </span>
            </div>

            <div className="ai-cards">
              <div className="ai-card">
                <h3>月末のがんばり要約</h3>
                <div className="ai-prompt">「今月の良かったことと前進をまとめて」</div>
                <p>短い1行メモから、忘れていたハイライトを自動抽出。</p>
              </div>
              <div className="ai-card">
                <h3>気分の波を分析</h3>
                <div className="ai-prompt">「落ち込んだ日と回復したきっかけは？」</div>
                <p>気分ログと本文の表から、自分の回復パターンを発見。</p>
              </div>
              <div className="ai-card">
                <h3>明日のToDo整理</h3>
                <div className="ai-prompt">「未完了タスクから明日やる3つを提案して」</div>
                <p>メモのモヤモヤと未完了ToDoをAIが優先整理。</p>
              </div>
              <div className="ai-card">
                <h3>過去ログ検索＆ラジオ</h3>
                <div className="ai-prompt">「去年の今頃、何に悩んでた？」</div>
                <p>NotebookLMに入れれば、1年分の音声振り返りも可能。</p>
              </div>
            </div>

            <div className="muse-banner">
              <div>
                <h3>Meta Muse と繋げば、毎週の振り返りまで自動化。</h3>
                <p>コネクターからスプレッドシートを繋ぐだけで、聞きにいく手間すら不要になります。</p>
              </div>
              <div className="muse-chips">
                <span className="muse-chip">毎週日曜に自動要約</span>
                <span className="muse-chip">カレンダー空き時間にToDo配置</span>
                <span className="muse-chip">別タブへ気分グラフ生成</span>
              </div>
            </div>
          </div>
        </section>

        {/* Compact FAQ */}
        <section id="faq">
          <div className="container">
            <div className="sec-head">
              <h2>よくある質問</h2>
              <p>Google連携でも、ログインなしのお試しからでも始められます。</p>
            </div>

            <div className="faq-grid">
              <div className="faq-box">
                <h3>無料で使えますか？</h3>
                <p>
                  はい。日記・ToDo・カレンダー・Googleスプレッドシート自動同期など基本機能はすべて無料、広告なしです。
                </p>
              </div>
              <div className="faq-box">
                <h3>日記の中身は開発者に見られますか？</h3>
                <p>
                  一切見られません。本文は開発者サーバーへ一切保存・ログ記録せず、専用シートのみを扱う最小権限（
                  <code>drive.file</code>）であなたのGoogleドライブへ保存します。
                </p>
              </div>
              <div className="faq-box">
                <h3>GoogleフォームやGASの設定は必要ですか？</h3>
                <p>
                  不要です。設定画面からGoogle連携を押すだけで、自分のドライブに{' '}
                  <code>SheetLog</code> フォルダと年別シートが自動作成されます。
                </p>
              </div>
              <div className="faq-box">
                <h3>スマホでもアプリみたいに動きますか？</h3>
                <p>
                  iPhone・Androidともに「ホーム画面に追加」でアプリ感覚で使え、PCとも同じGoogleアカウントで自動同期されます。
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="cta-strip">
          <div className="container">
            <h2>まずは無料で、1行書いてみる。</h2>
            <p>Googleログインですぐ同期も、ログインなしのお試し利用も選べます。</p>
            <a href="/app" onClick={go('/app')} className="btn btn-green">
              <span>{isReturning ? '記録を続ける' : 'SheetLog を開く'}</span>
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="5" y1="12" x2="19" y2="12" />
                <polyline points="12 5 19 12 12 19" />
              </svg>
            </a>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="footer">
        <div className="container footer-inner">
          <div>
            <strong>SheetLog</strong> · © {demoDates.year} Hidapia Studio
          </div>
          <div className="footer-links">
            <a href="/app" onClick={go('/app')}>
              アプリ
            </a>
            <a href="/privacy" onClick={go('/privacy')}>
              プライバシーポリシー
            </a>
            <a href="/terms" onClick={go('/terms')}>
              利用規約
            </a>
          </div>
        </div>
      </footer>
    </div>
  )
}
