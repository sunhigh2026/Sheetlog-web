import type { MoodLevel } from '../../shared/sync'

export interface AppTranslation {
  meta: {
    title: string
  }
  common: {
    cancel: string
    save: string
    close: string
    delete: string
    edit: string
    none: string
    now: string
    today: string
    tomorrow: string
    overdue: string
    unknownDate: string
    addTagPlaceholder: string
    optional: string
    language: string
  }
  nav: {
    home: string
    diary: string
    todo: string
    settings: string
  }
  moods: Record<MoodLevel, string>
  moodOptionalLabel: string
  priorities: {
    high: string
    medium: string
    low: string
  }
  defaultTags: string[]
  header: {
    offline: string
    syncing: string
    synced: string
    syncError: string
    trialMode: string
    syncNow: string
    openSheet: string
    retry: string
    login: string
  }
  welcome: {
    tagline: string
    description: string
    googleCta: string
    privacyNote: string
    oauthNoticeTitle: string
    oauthNoticeReason: string
    oauthNoticeSteps: readonly [string, string, string]
    trialCta: string
    trialNote: string
    privacyLink: string
    termsLink: string
    backToLp: string
    checking: string
  }
  banners: {
    guestMessage: string
    guestCta: string
    firstRecordTitle: string
    firstRecordBody: string
    pwaAddBtn: string
    dismiss: string
  }
  composer: {
    diaryPlaceholder: string
    todoPlaceholder: string
    modeDiary: string
    modeTodo: string
    submitDiary: string
    submitTodo: string
    voiceStart: string
    voiceStop: string
    voiceUnsupported: string
    voiceDenied: string
    voiceError: string
    voiceListening: string
    guestInlineNote: string
    dueDate: string
    priority: string
    repeat: string
    clearDate: string
  }
  repeatLabels: {
    none: string
    daily: string
    weekly: string
    monthly: string
  }
  home: {
    todaysLog: string
    todaysCount: (n: number) => string
    emptyTitle: string
    emptySubtitle: string
    pendingTodos: string
    viewAll: string
    savedDiary: string
    savedTodo: string
    deleted: string
    undo: string
  }
  onThisDay: {
    title: string
    buttonLabel: string
    lastMonth: string
    lastYear: string
    count: (n: number) => string
    viewDay: string
    showMore: (n: number) => string
    collapse: string
    loading: string
    emptyMessage: string
  }
  diary: {
    title: string
    count: (shown: number, total: number, filtered: boolean) => string
    aiCopy: string
    aiCopyTitle: string
    copyScopeAria: string
    copyFiltered: string
    copyWeek: string
    copyMonth: (monthLabel: string) => string
    copiedToast: string
    searchPlaceholder: string
    clearFilters: string
    filterAllMoods: string
    filterNoMood: string
    filterAllTags: string
    emptyNoMatch: string
    emptyNoEntries: string
    emptyDateHint: (dateLabel: string) => string
    writeForDate: string
    postToX: string
    convertToTodo: string
    convertedToTodo: string
    monthlySummary: (days: number, totalDays: number) => string
    moodAvg: (avg: string) => string
    dateUnknownBadge: string
  }
  todo: {
    title: string
    incompleteCount: (n: number) => string
    completedHeading: (n: number) => string
    showMoreCompleted: (remaining: number) => string
    searchPlaceholder: string
    allTags: string
    allPriorities: string
    emptyIncomplete: string
    emptyFiltered: string
    convertToDiary: string
    convertedToDiary: string
    completedToast: string
    completedRepeatToast: (nextDue: string) => string
    completedAtLabel: (formatted: string) => string
    reopenedToast: string
    undo: string
  }
  edit: {
    editDiaryTitle: string
    editTodoTitle: string
    dateLabel: string
    timeLabel: string
    dateUnknownLabel: string
    bodyLabel: string
    todoBodyLabel: string
    tagsLabel: string
    moodLabel: string
    dueLabel: string
    priorityLabel: string
    repeatLabel: string
    statusLabel: string
    statusOpen: string
    statusDone: string
  }
  tags: {
    title: string
    subtitle: string
    placeholder: string
    add: string
    duplicateError: string
    empty: string
    removeAria: (tag: string) => string
  }
  settings: {
    title: string
    languageTitle: string
    languageDesc: string
    googleCardTitle: string
    connectedAs: (email: string) => string
    notConnectedDesc: string
    connectGoogle: string
    syncNow: string
    openFolder: string
    openDiarySheet: string
    openTodoSheet: string
    disconnect: string
    revokeLink: string
    revokeNote: string
    pwaTitle: string
    pwaDesc: string
    pwaButton: string
    pwaInstalled: string
    shareXButton: string
    shareXText: string
    tipsTitle: string
    tipsItems: readonly string[]
    privacyLink: string
    termsLink: string
    lpLink: string
  }
  changelog: {
    title: string
    subtitle: string
    menuLabel: string
    menuDesc: string
    newBadge: string
    latestBadge: string
    lpLink: string
  }
  pwa: {
    iosTitle: string
    iosNonSafariNote: string
    iosStep1: string
    iosStep2: string
    browserTitle: string
    browserBody: string
    gotIt: string
  }
  syncErrors: {
    offline: string
    network: string
    authExpired: string
    quota: string
    permission: string
    schemaMismatch: (fileName?: string) => string
    generic: string
  }
  toasts: {
    localMerged: string
    switchedAccount: string
    loginFailed: string
    loggedOut: string
    saved: string
    updated: string
    deleted: string
  }
  dateTimePopover: {
    title: string
    dateUnknownToggle: string
    year: string
    month: string
    day: string
    hour: string
    minute: string
    apply: string
  }
  dateFormat: {
    locale: string
  }
}

export const appTranslations: Record<'ja' | 'en', AppTranslation> = {
  ja: {
    meta: {
      title: 'ログピア（Logpia）｜Googleスプレッドシートで書く無料の日記・1行ログアプリ',
    },
    common: {
      cancel: 'キャンセル',
      save: '保存',
      close: '閉じる',
      delete: '削除',
      edit: '編集',
      none: 'なし',
      now: '今',
      today: '今日',
      tomorrow: '明日',
      overdue: '期限超過',
      unknownDate: '日付不明',
      addTagPlaceholder: '# タグを入力…',
      optional: '任意',
      language: '言語 / Language',
    },
    nav: {
      home: 'Home',
      diary: '日記',
      todo: 'ToDo',
      settings: '設定',
    },
    moods: {
      1: 'つらい',
      2: 'いまいち',
      3: 'ふつう',
      4: 'よい',
      5: '最高',
    },
    moodOptionalLabel: '気分（任意）',
    priorities: {
      high: '高',
      medium: '中',
      low: '低',
    },
    defaultTags: ['仕事', '日常', '学び', '健康', '買い物'],
    header: {
      offline: 'オフライン',
      syncing: '同期中…',
      synced: '同期済み',
      syncError: '同期エラー',
      trialMode: 'お試し中',
      syncNow: '今すぐ同期',
      openSheet: 'シートを開く',
      retry: '再試行',
      login: 'Google連携',
    },
    welcome: {
      tagline: '毎日の日記も、今日のToDoも。\nあなたのGoogleスプレッドシートへ。',
      description: '開発者のサーバーには保存しません。ブラウザからそのままあなたのGoogleドライブに自動でたまります。',
      googleCta: 'Googleでログインして始める',
      privacyNote: '※Logpiaが作った日記ファイルだけを使います。あなたの写真や他の書類は一切見えません。',
      oauthNoticeTitle: '初回ログイン時に「確認されていません」と出たときは？',
      oauthNoticeReason: '現在Googleの確認手続き中のため表示される場合がありますが、安全にご利用いただけます。',
      oauthNoticeSteps: [
        '画面左下の「詳細」をクリック',
        '一番下の「Logpia（安全ではないページ）に移動」をクリック',
        '次の画面で「続行」を押すとログイン完了です',
      ],
      trialCta: 'ログインせずにお試しする',
      trialNote: '※お試し中はブラウザ内に一時保存されます。ブラウザの履歴やデータを消すと記録も消えるため、長く残したいときはGoogle連携がおすすめです。',
      privacyLink: 'プライバシーポリシー',
      termsLink: '利用規約',
      backToLp: '紹介ページへ',
      checking: '確認中…',
    },
    banners: {
      guestMessage: 'お試し中：ブラウザのデータ消去で記録も消えます。Google連携で安全に保存されます。',
      guestCta: 'Google連携',
      firstRecordTitle: '最初の記録を保存しました',
      firstRecordBody: 'ホーム画面に追加すると、ストアからのダウンロード不要で1タップ起動できます。',
      pwaAddBtn: 'ホーム画面に追加',
      dismiss: '閉じる',
    },
    composer: {
      diaryPlaceholder: 'いま思いついたことを書く…',
      todoPlaceholder: 'やることを書く…',
      modeDiary: '日記',
      modeTodo: 'ToDo',
      submitDiary: '記録する',
      submitTodo: '追加する',
      voiceStart: '音声入力',
      voiceStop: '音声入力を停止',
      voiceUnsupported: 'このブラウザは音声入力に対応していません',
      voiceDenied: 'マイクの使用が許可されていません',
      voiceError: '音声入力に失敗しました',
      voiceListening: '聞き取り中…（もう一度押すと停止）',
      guestInlineNote: '※今はブラウザに一時保存されます（データ消去で消えます）。あとからGoogle連携へ引き継げます。',
      dueDate: '期限',
      priority: '優先度',
      repeat: '繰返',
      clearDate: '解除',
    },
    repeatLabels: {
      none: 'なし',
      daily: '毎日',
      weekly: '毎週',
      monthly: '毎月',
    },
    home: {
      todaysLog: '今日のログ',
      todaysCount: (n) => `${n}件`,
      emptyTitle: 'まだ今日の記録はありません',
      emptySubtitle: '思いついたことをひとこと残してみましょう。',
      pendingTodos: '未完了のToDo',
      viewAll: 'すべて見る',
      savedDiary: '日記を記録しました',
      savedTodo: 'ToDoを追加しました',
      deleted: '削除しました',
      undo: '元に戻す',
    },
    onThisDay: {
      title: '過去の今日',
      buttonLabel: '過去の今日',
      lastMonth: '先月の今日',
      lastYear: '去年の今日',
      count: (n) => `${n}件`,
      viewDay: 'この日の日記を見る',
      showMore: (n) => `他 ${n} 件を表示`,
      collapse: '折りたたむ',
      loading: '過去の記録を読み込み中…',
      emptyMessage: '先月・去年の今日の記録はまだありません。',
    },
    diary: {
      title: '日記',
      count: (shown, total, filtered) => (filtered ? `${shown}件 / 全${total}件` : `${shown}件`),
      aiCopy: 'AI用にコピー',
      aiCopyTitle: '現在表示中の日記をAI振り返り用にコピー',
      copyScopeAria: 'コピー期間を選択',
      copyFiltered: '表示中をコピー',
      copyWeek: '今週をコピー',
      copyMonth: (monthLabel) => `${monthLabel}をコピー`,
      copiedToast: 'GeminiやGemini notebookにそのまま貼れます',
      searchPlaceholder: 'キーワードで検索…',
      clearFilters: '解除',
      filterAllMoods: 'すべての気分',
      filterNoMood: '気分なし',
      filterAllTags: 'すべてのタグ',
      emptyNoMatch: '条件に一致する日記はありません',
      emptyNoEntries: 'まだ日記はありません',
      emptyDateHint: (dateLabel) => `${dateLabel} はまだ記録がありません`,
      writeForDate: 'この日の日記を書く',
      postToX: 'ポスト',
      convertToTodo: 'ToDoに変換',
      convertedToTodo: 'ToDoへ移動しました',
      monthlySummary: (days, totalDays) => `${days} / ${totalDays}日`,
      moodAvg: (avg) => `平均 ${avg}`,
      dateUnknownBadge: '日付不明',
    },
    todo: {
      title: 'ToDo',
      incompleteCount: (n) => `未完了 ${n}件`,
      completedHeading: (n) => `完了済み（${n}件）`,
      showMoreCompleted: (remaining) => `さらに表示（残り${remaining}件）`,
      searchPlaceholder: 'ToDoを検索…',
      allTags: 'すべてのタグ',
      allPriorities: 'すべての優先度',
      emptyIncomplete: '未完了のToDoはありません',
      emptyFiltered: '条件に一致するToDoはありません',
      convertToDiary: '日記に変換',
      convertedToDiary: '日記へ移動しました',
      completedToast: '完了にしました',
      completedRepeatToast: (nextDue) => `完了にしました（次回 ${nextDue} を追加）`,
      completedAtLabel: (formatted) => `完了 ${formatted}`,
      reopenedToast: '未完了に戻しました',
      undo: '元に戻す',
    },
    edit: {
      editDiaryTitle: '日記を編集',
      editTodoTitle: 'ToDoを編集',
      dateLabel: '日付',
      timeLabel: '時刻',
      dateUnknownLabel: '日付不明として保存',
      bodyLabel: '本文',
      todoBodyLabel: '内容',
      tagsLabel: 'タグ',
      moodLabel: '気分（任意）',
      dueLabel: '期限',
      priorityLabel: '優先度',
      repeatLabel: '繰り返し',
      statusLabel: '状態',
      statusOpen: '未完了',
      statusDone: '完了',
    },
    tags: {
      title: 'タグ管理',
      subtitle: 'よく使うタグを先に登録しておくと1タップで選べます。',
      placeholder: '新しいタグを追加',
      add: '追加',
      duplicateError: 'すでに登録されているタグです',
      empty: 'カスタムタグはまだありません',
      removeAria: (tag) => `${tag}を削除`,
    },
    settings: {
      title: '設定',
      languageTitle: '言語 / Language',
      languageDesc: '表示言語を切り替えます。既存の日本語シートはそのまま維持されます。',
      googleCardTitle: 'Googleドライブ連携',
      connectedAs: (email) => `${email} で連携中`,
      notConnectedDesc: 'Googleドライブに連携すると、日記は年別ファイル、ToDoは専用ファイルへ自動保存されます。',
      connectGoogle: 'Googleで連携する',
      syncNow: '今すぐ同期',
      openFolder: 'Logpiaフォルダを開く',
      openDiarySheet: '今年の日記シートを開く',
      openTodoSheet: 'ToDoシートを開く',
      disconnect: 'ログアウト',
      revokeLink: 'Googleアカウントのアクセス権限を管理',
      revokeNote: '連携を完全に解除したい場合は、Googleアカウントの権限設定画面から「Logpia」を削除できます。',
      pwaTitle: 'ホーム画面に追加して使う',
      pwaDesc: 'ストアからのダウンロード不要で、ホーム画面から1タップで開けます。',
      pwaButton: 'ホーム画面に追加',
      pwaInstalled: 'アプリとして利用中です',
      shareXButton: 'Logpia を X でシェアする',
      shareXText: '自分のGoogleスプレッドシートに自動でたまる日記帳「Logpia」を使っています。 #Logpia',
      tipsTitle: '使い方のヒント',
      tipsItems: [
        '日記は年別（Logpia 2026 など）、ToDoは専用ファイル（Logpia ToDo）に分かれて自動保存されます。',
        '日記タブの「AI用にコピー」を使うと、GeminiやGemini notebookへそのまま貼って振り返れます。',
        'スプレッドシートのA列（ID列）と1行目ヘッダーは同期に使うため変更しないでください。',
      ],
      privacyLink: 'プライバシーポリシー',
      termsLink: '利用規約',
      lpLink: '紹介ページへ',
    },
    changelog: {
      title: 'お知らせ・更新履歴',
      subtitle: 'Logpia の最近のアップデート',
      menuLabel: 'お知らせ・更新履歴',
      menuDesc: '新機能や改善点を確認できます',
      newBadge: 'NEW',
      latestBadge: '最新',
      lpLink: '更新履歴',
    },
    pwa: {
      iosTitle: 'ホーム画面に追加する手順',
      iosNonSafariNote: '右下のメニュー等から「Safariで開く」とホーム画面に追加できます。',
      iosStep1: '画面下の共有ボタン（□↑）をタップ',
      iosStep2: 'メニュー内の「ホーム画面に追加」をタップし、右上の「追加」を押す',
      browserTitle: 'ホーム画面に追加するには',
      browserBody: 'ブラウザのメニュー（右上または右下の「…」や「⋮」）から「ホーム画面に追加」または「アプリをインストール」を選択してください。',
      gotIt: '閉じる',
    },
    syncErrors: {
      offline: 'オフラインです。記録は端末に保存され、オンライン復帰後に自動同期されます。',
      network: 'ネットワークに接続できません。記録は端末に保存されています。',
      authExpired: 'ログインの有効期限が切れました。もう一度Google連携してください。',
      quota: 'Google APIの利用上限に達しました。少し待ってから再試行してください。',
      permission: 'スプレッドシートへのアクセス権限が確認できませんでした。再連携してください。',
      schemaMismatch: (fileName) =>
        `スプレッドシート${fileName ? `（${fileName}）` : ''}の列構成が変更されているため同期を一時停止しました。データ保護のため元の列構成へ戻してください。`,
      generic: '同期に失敗しました。少し待ってから再試行してください。',
    },
    toasts: {
      localMerged: 'お試し中の記録をGoogleドライブへ引き継ぎました',
      switchedAccount: 'アカウントを切り替えたため、前アカウントの表示データをクリアしました',
      loginFailed: 'Googleログインに失敗しました。もう一度お試しください。',
      loggedOut: 'ログアウトしました',
      saved: '保存しました',
      updated: '更新しました',
      deleted: '削除しました',
    },
    dateTimePopover: {
      title: '日時を設定',
      dateUnknownToggle: '日付不明',
      year: '年',
      month: '月',
      day: '日',
      hour: '時',
      minute: '分',
      apply: '決定',
    },
    dateFormat: {
      locale: 'ja-JP',
    },
  },
  en: {
    meta: {
      title: 'Logpia — A minimal journal that saves straight to Google Sheets',
    },
    common: {
      cancel: 'Cancel',
      save: 'Save',
      close: 'Close',
      delete: 'Delete',
      edit: 'Edit',
      none: 'None',
      now: 'Now',
      today: 'Today',
      tomorrow: 'Tomorrow',
      overdue: 'Overdue',
      unknownDate: 'No date',
      addTagPlaceholder: '# Add tag…',
      optional: 'optional',
      language: 'Language',
    },
    nav: {
      home: 'Home',
      diary: 'Diary',
      todo: 'ToDo',
      settings: 'Settings',
    },
    moods: {
      1: 'Rough',
      2: 'Low',
      3: 'Okay',
      4: 'Good',
      5: 'Great',
    },
    moodOptionalLabel: 'Mood (optional)',
    priorities: {
      high: 'High',
      medium: 'Medium',
      low: 'Low',
    },
    defaultTags: ['work', 'daily', 'learning', 'health', 'shopping'],
    header: {
      offline: 'Offline',
      syncing: 'Syncing…',
      synced: 'Synced',
      syncError: 'Sync issue',
      trialMode: 'Guest mode',
      syncNow: 'Sync now',
      openSheet: 'Open Sheet',
      retry: 'Retry',
      login: 'Sign in',
    },
    welcome: {
      tagline: 'Daily notes and ToDos,\nsaved straight to your Google Sheets.',
      description: 'Nothing is stored on our servers. Everything you write syncs directly to your own Google Drive from your browser.',
      googleCta: 'Continue with Google',
      privacyNote: 'Logpia only accesses the journal files it creates. Your photos and other files stay completely private.',
      oauthNoticeTitle: 'Seeing "This app isn’t verified"?',
      oauthNoticeReason: 'Google verification may be in progress, but you can continue safely.',
      oauthNoticeSteps: [
        'Click "Advanced" in the bottom-left corner',
        'Click "Go to Logpia (unsafe)" at the bottom',
        'Click "Continue" on the next screen to finish signing in',
      ],
      trialCta: 'Try without signing in',
      trialNote: 'Guest entries are stored temporarily in this browser. Clearing browser data removes them — connect Google anytime to keep your notes safe.',
      privacyLink: 'Privacy',
      termsLink: 'Terms',
      backToLp: 'About Logpia',
      checking: 'Checking…',
    },
    banners: {
      guestMessage: 'Guest mode: clearing browser data erases entries. Connect Google to save safely to Drive.',
      guestCta: 'Connect Google',
      firstRecordTitle: 'First entry saved',
      firstRecordBody: 'Add Logpia to your Home Screen for 1-tap access — no app store download needed.',
      pwaAddBtn: 'Add to Home Screen',
      dismiss: 'Dismiss',
    },
    composer: {
      diaryPlaceholder: 'What’s on your mind right now…',
      todoPlaceholder: 'Add a task…',
      modeDiary: 'Diary',
      modeTodo: 'ToDo',
      submitDiary: 'Log entry',
      submitTodo: 'Add task',
      voiceStart: 'Voice input',
      voiceStop: 'Stop recording',
      voiceUnsupported: 'Voice input is not supported in this browser',
      voiceDenied: 'Microphone permission was denied',
      voiceError: 'Voice input failed',
      voiceListening: 'Listening… (tap again to stop)',
      guestInlineNote: 'Saved temporarily in this browser (cleared if site data is wiped). You can sync to Google later.',
      dueDate: 'Due',
      priority: 'Priority',
      repeat: 'Repeat',
      clearDate: 'Clear',
    },
    repeatLabels: {
      none: 'None',
      daily: 'Daily',
      weekly: 'Weekly',
      monthly: 'Monthly',
    },
    home: {
      todaysLog: 'Today’s log',
      todaysCount: (n) => `${n} ${n === 1 ? 'entry' : 'entries'}`,
      emptyTitle: 'Nothing logged today yet',
      emptySubtitle: 'Jot down a quick line whenever something comes up.',
      pendingTodos: 'Open ToDos',
      viewAll: 'View all',
      savedDiary: 'Entry logged',
      savedTodo: 'ToDo added',
      deleted: 'Deleted',
      undo: 'Undo',
    },
    onThisDay: {
      title: 'On this day',
      buttonLabel: 'On This Day',
      lastMonth: 'Last month',
      lastYear: 'Last year',
      count: (n) => `${n} ${n === 1 ? 'entry' : 'entries'}`,
      viewDay: 'View in Diary',
      showMore: (n) => `Show ${n} more`,
      collapse: 'Collapse',
      loading: 'Loading past entries…',
      emptyMessage: 'No entries from last month or last year on this day yet.',
    },
    diary: {
      title: 'Diary',
      count: (shown, total, filtered) =>
        filtered ? `${shown} / ${total}` : `${shown} ${shown === 1 ? 'entry' : 'entries'}`,
      aiCopy: 'Copy for AI',
      aiCopyTitle: 'Copy visible entries to paste into your AI tool',
      copyScopeAria: 'Choose copy range',
      copyFiltered: 'Copy visible',
      copyWeek: 'Copy this week',
      copyMonth: (monthLabel) => `Copy ${monthLabel}`,
      copiedToast: 'Copied — paste straight into Gemini or your AI chat',
      searchPlaceholder: 'Search entries…',
      clearFilters: 'Clear',
      filterAllMoods: 'All moods',
      filterNoMood: 'No mood',
      filterAllTags: 'All tags',
      emptyNoMatch: 'No entries match your filters',
      emptyNoEntries: 'No diary entries yet',
      emptyDateHint: (dateLabel) => `No entries on ${dateLabel} yet`,
      writeForDate: 'Write for this day',
      postToX: 'Post to X',
      convertToTodo: 'Move to ToDo',
      convertedToTodo: 'Moved to ToDo',
      monthlySummary: (days, totalDays) => `${days} / ${totalDays} days`,
      moodAvg: (avg) => `Avg ${avg}`,
      dateUnknownBadge: 'No date',
    },
    todo: {
      title: 'ToDo',
      incompleteCount: (n) => `${n} open`,
      completedHeading: (n) => `Completed (${n})`,
      showMoreCompleted: (remaining) => `Show more (${remaining} left)`,
      searchPlaceholder: 'Search ToDos…',
      allTags: 'All tags',
      allPriorities: 'All priorities',
      emptyIncomplete: 'No open ToDos',
      emptyFiltered: 'No ToDos match your filters',
      convertToDiary: 'Move to Diary',
      convertedToDiary: 'Moved to Diary',
      completedToast: 'Marked as done',
      completedRepeatToast: (nextDue) => `Done (next due ${nextDue} added)`,
      completedAtLabel: (formatted) => `Done ${formatted}`,
      reopenedToast: 'Reopened task',
      undo: 'Undo',
    },
    edit: {
      editDiaryTitle: 'Edit entry',
      editTodoTitle: 'Edit ToDo',
      dateLabel: 'Date',
      timeLabel: 'Time',
      dateUnknownLabel: 'Save without date',
      bodyLabel: 'Entry',
      todoBodyLabel: 'Task',
      tagsLabel: 'Tags',
      moodLabel: 'Mood (optional)',
      dueLabel: 'Due date',
      priorityLabel: 'Priority',
      repeatLabel: 'Repeat',
      statusLabel: 'Status',
      statusOpen: 'Open',
      statusDone: 'Done',
    },
    tags: {
      title: 'Tags',
      subtitle: 'Save frequent tags for quick 1-tap selection.',
      placeholder: 'New tag',
      add: 'Add',
      duplicateError: 'That tag already exists',
      empty: 'No custom tags yet',
      removeAria: (tag) => `Remove ${tag}`,
    },
    settings: {
      title: 'Settings',
      languageTitle: 'Language',
      languageDesc: 'Choose your display language. Existing Japanese sheets stay intact and fully compatible.',
      googleCardTitle: 'Google Drive sync',
      connectedAs: (email) => `Connected as ${email}`,
      notConnectedDesc: 'Connect Google Drive to auto-save yearly diary files and a shared ToDo sheet.',
      connectGoogle: 'Connect Google',
      syncNow: 'Sync now',
      openFolder: 'Open Logpia folder',
      openDiarySheet: 'Open this year’s Diary sheet',
      openTodoSheet: 'Open ToDo sheet',
      disconnect: 'Sign out',
      revokeLink: 'Manage Google account permissions',
      revokeNote: 'To revoke access completely, remove Logpia from your Google Account permissions page.',
      pwaTitle: 'Add to Home Screen',
      pwaDesc: 'Launch Logpia in one tap — no app store download required.',
      pwaButton: 'Add to Home Screen',
      pwaInstalled: 'Running as installed app',
      shareXButton: 'Share Logpia on X',
      shareXText: 'Using Logpia — a minimal journal that saves straight to my own Google Sheets. #Logpia',
      tipsTitle: 'Tips',
      tipsItems: [
        'Diary entries are organized yearly (e.g., Logpia 2026) and ToDos live in a single Logpia ToDo file.',
        'Use "Copy for AI" on the Diary tab to paste reflections directly into Gemini, ChatGPT, or Claude.',
        'Keep column A (ID) and row 1 headers unchanged so sync stays safe.',
      ],
      privacyLink: 'Privacy',
      termsLink: 'Terms',
      lpLink: 'About Logpia',
    },
    changelog: {
      title: 'What’s New',
      subtitle: 'Recent updates to Logpia',
      menuLabel: 'What’s New',
      menuDesc: 'See recent features and improvements',
      newBadge: 'NEW',
      latestBadge: 'Latest',
      lpLink: 'Changelog',
    },
    pwa: {
      iosTitle: 'Add to Home Screen',
      iosNonSafariNote: 'Open this page in Safari from the menu to add it to your Home Screen.',
      iosStep1: 'Tap the Share button (□↑) at the bottom of Safari',
      iosStep2: 'Tap "Add to Home Screen", then tap "Add" in the top-right corner',
      browserTitle: 'Add to Home Screen',
      browserBody: 'Open your browser menu (⋮ or …) and choose "Add to Home Screen" or "Install app".',
      gotIt: 'Got it',
    },
    syncErrors: {
      offline: 'You’re offline. Changes are saved locally and will sync when you’re back online.',
      network: 'Unable to connect. Your entries remain safely saved on this device.',
      authExpired: 'Your session expired. Please sign in with Google again.',
      quota: 'Google API rate limit reached. Please wait a moment and try again.',
      permission: 'Sheet access permission could not be verified. Please reconnect Google.',
      schemaMismatch: (fileName) =>
        `Sync paused because column headers in ${fileName ?? 'your sheet'} changed. Restore the original row 1 headers to protect your data.`,
      generic: 'Sync failed. Please try again in a moment.',
    },
    toasts: {
      localMerged: 'Moved your guest entries to Google Drive',
      switchedAccount: 'Switched account — cleared previous account’s local cache',
      loginFailed: 'Google sign-in failed. Please try again.',
      loggedOut: 'Signed out',
      saved: 'Saved',
      updated: 'Updated',
      deleted: 'Deleted',
    },
    dateTimePopover: {
      title: 'Set date & time',
      dateUnknownToggle: 'No date',
      year: 'Year',
      month: 'Month',
      day: 'Day',
      hour: 'Hour',
      minute: 'Minute',
      apply: 'Done',
    },
    dateFormat: {
      locale: 'en-US',
    },
  },
}
