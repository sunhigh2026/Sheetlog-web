import { STORAGE_KEYS } from '../services/storage'

export interface ChangelogEntry {
  id: string
  date: string // YYYY-MM-DD
  title: {
    ja: string
    en: string
  }
  items: {
    ja: string[]
    en: string[]
  }
}

/**
 * Static user-facing changelog entries sorted newest-first.
 * To announce a new update, prepend one entry to the top of this array.
 */
export const CHANGELOG_ENTRIES: readonly ChangelogEntry[] = [
  {
    id: '2027-01-02-weather-icons',
    date: '2027-01-02',
    title: {
      ja: '気分の天気アイコンをより直感的な5段階（雨・くもり・晴れ時々くもり・晴れ・虹）へ見直しました',
      en: 'Refreshed the 5 mood weather icons (Rain, Cloudy, Partly Cloudy, Sunny, Rainbow)',
    },
    items: {
      ja: [
        '気分の保存値（1〜5）はそのままに、アイコンの見た目だけを直感的な5段階へ統一しました。',
      ],
      en: [
        'Updated only the icon artwork for clarity while keeping all saved mood values (1–5) unchanged.',
      ],
    },
  },
  {
    id: '2027-01-01-on-this-day',
    date: '2027-01-01',
    title: {
      ja: '日記タブの「過去の今日」ボタンから、先月の今日・去年の今日を振り返れるようになりました',
      en: 'Added the “On This Day” button in the Diary tab to revisit last month and last year',
    },
    items: {
      ja: [
        'ホーム画面は「入力フォーム＋今日のログ」のすっきりした構成のまま、振り返りたいときだけ日記タブのボタンから開けます。',
        '記録のない過去年ファイルを勝手に作成することはありません。',
      ],
      en: [
        'Keeps Home focused on writing and today’s log while letting you check past entries on demand from Diary.',
        'Previous-year spreadsheets are read only when they already exist — never created empty.',
      ],
    },
  },
  {
    id: '2026-12-31-todo-completed-repeat',
    date: '2026-12-31',
    title: {
      ja: 'ToDoに「完了日時の自動記録」と「繰り返し（毎日・毎週・毎月）」を追加しました',
      en: 'Added automatic completion timestamps and repeat rules (Daily / Weekly / Monthly) to ToDo',
    },
    items: {
      ja: [
        'ToDoを完了した日時が自動で記録され、完了済み一覧に控えめに表示されます。',
        '既存の7列シートとも互換性を保ち、初回書き込み時に自動で列を追加します。',
      ],
      en: [
        'Completed ToDos automatically save the date and time you checked them off.',
        'Fully compatible with existing 7-column ToDo sheets with automatic header upgrade on write.',
      ],
    },
  },
  {
    id: '2026-12-29-calendar-heatmap-i18n',
    date: '2026-12-29',
    title: {
      ja: '記録量に応じて色づくカレンダーヒートマップと、英語表示（JA/EN）に対応しました',
      en: 'Added calendar entry-count heatmap and English language support (JA/EN)',
    },
    items: {
      ja: [
        '日記カレンダーの各日付セルが投稿件数に応じたベージュ3段階の濃淡で表示されます。',
        '設定画面やLPヘッダーから JA / EN を切り替えられます。',
      ],
      en: [
        'Calendar cells show a subtle 3-level warm beige tint based on daily entry count.',
        'Switch between JA and EN from Settings or the landing page header.',
      ],
    },
  },
] as const

export const CHANGELOG_STORAGE_KEY = 'logpia_last_read_changelog_id'

const EXISTING_USER_KEYS = [
  STORAGE_KEYS.diary,
  STORAGE_KEYS.todo,
  STORAGE_KEYS.wasConnected,
  STORAGE_KEYS.guestMode,
] as const

export function getLatestChangelogId(): string | null {
  return CHANGELOG_ENTRIES[0]?.id ?? null
}

export function readLastReadChangelogId(): string | null {
  try {
    return localStorage.getItem(CHANGELOG_STORAGE_KEY)
  } catch {
    return null
  }
}

export function markChangelogAsRead(): void {
  const latestId = getLatestChangelogId()
  if (!latestId) return
  try {
    localStorage.setItem(CHANGELOG_STORAGE_KEY, latestId)
  } catch {
    // Ignore storage access errors gracefully
  }
}

/**
 * Determine whether to show the subtle unread dot for the current device.
 * - Existing users who have used Logpia before see the dot until they open What's New.
 * - Brand-new visitors (no prior local data/session flags) quietly initialize as read so
 *   day-one onboarding stays calm and distraction-free.
 */
export function resolveInitialUnreadChangelog(): boolean {
  const latestId = getLatestChangelogId()
  if (!latestId) return false
  try {
    const lastRead = localStorage.getItem(CHANGELOG_STORAGE_KEY)
    if (lastRead) {
      return lastRead !== latestId
    }
    const isExistingUser = EXISTING_USER_KEYS.some((key) => {
      const value = localStorage.getItem(key)
      return value !== null && value !== '' && value !== 'false' && value !== '[]'
    })
    if (!isExistingUser) {
      localStorage.setItem(CHANGELOG_STORAGE_KEY, latestId)
      return false
    }
    return true
  } catch {
    return false
  }
}
