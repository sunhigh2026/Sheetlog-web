# Logpia Design System Specification（Flutter / Android 同期用）

現行の Web 版 Logpia（React / Tailwind CSS v4）から抽出した、デザイン完全一致のための公式トークン・レイアウト・SVG 仕様書です。

---

## 1. カラーパレット

### 1.1 ベース・テキスト・アクセント（アプリ本体 / LP 共通）

| 用途 | CSS変数 / 名称 | HEX | 備考 |
|---|---|---|---|
| アプリ背景（生成り） | `--paper-bg` | `#F7F6F2` | アプリ本体の主背景 |
| LP / 初期スプラッシュ背景 | `--lp-paper` | `#FAF9F5` | HTML/body 初期背景・`OnThisDayCard` 背景・ホバー淡色 |
| 補助背景（サンド） | `--lp-paper-alt` | `#F2EFE9` | 補助面・セクション背景 |
| カード背景（白） | `--card-bg` | `#FFFFFF` | `.paper-card` |
| 主枠線（ヘアライン） | `--hairline` | `#E6E3DA` | カード・入力・未選択チップ（LP/一部カードは `#E6E2D8`） |
| 罫線・区切り線 | `--divider` | `#F0EEE7` | リスト行区切り・セクション内ディバイダ |
| 補助区切り線 | - | `#EFECE4` | `OnThisDayCard` 内ディバイダ |
| サブカード枠線 | - | `#EAE6DC` | `OnThisDayCard` 内白カード枠線 |
| 本文・主テキスト | `--ink-primary` | `#232220` | プライマリテキスト・主ボタン背景 |
| 主ボタンホバー | - | `#353431` | プライマリダークボタンのホバー |
| 副テキスト | `--ink-secondary` | `#78756E` | 見出し・補助ラベル |
| 副テキスト（やや濃） | `--lp-ink-muted` | `#5D645E` | 案内文・リンク |
| 控えめテキスト | `--ink-muted` | `#A5A29A` | タイムスタンプ・操作ヒント・取消線後テキスト |
| 補助グレーテキスト | - | `#8A877F` / `#9A978F` | メタ情報・タグ |
| プレースホルダー | `--ink-placeholder` | `#B0ADA5` | 入力欄プレースホルダー |
| **シートグリーン（主ブランド色）** | `--lp-green` | `#1D6F42` | 気分なしドット・強調ボタン・バッジ・アクティブ繰返チップ |
| シートグリーン（ホバー） | `--lp-green-hover` | `#165934` | ホバー時 |
| シートグリーン（淡背景） | - | `#EFF6F1` | `OnThisDayCard` バッジ・`RepeatChip` 選択時背景 |
| シートグリーン（淡枠線） | - | `#DCE6DF` | `OnThisDayCard` バッジ枠線 |
| セージグリーン（アプリ内補助） | `--sage` | `#5B7B6F` | 同期完了ドット・完了チェック丸・選択中フォーカス |
| セージ淡背景 | `--sage-soft` | `#EEF3F1` | 選択中タグチップ・今日/週末プリセット背景 |
| アンバー（ロゴ・強調） | `--lp-amber` | `#D49A5A` | ブランド虹ロゴ内側・マーカー |
| アンバー淡背景 | `--lp-amber-soft` | `#FBF3E8` | 新規行ハイライト・注意背景 |
| アンバー淡枠線 | `--lp-amber-border` | `#ECD9BE` | アンバー系枠線 |
| ピーチ淡背景（「最高」気分） | `--peach-soft` | `#FDF0E6` | Mood Level 5 バッジ背景 |
| ピーチ文字（「最高」気分） | - | `#B66843` / `#C2744E` | Mood Level 5 ラベル・アクティブ線色 |
| セグメント背景 | - | `#F4F2EC` / `#ECEAE2` | 日記⇄ToDo 切替・未完了⇄完了 切替 |

### 1.2 カレンダー ヒートマップ（ウォームベージュ 3 段階）

| 投稿件数 | 背景色 | ホバー色 | 枠線（凡例用） |
|---|---|---|---|
| 0 件（未記入） | 透明 | `#FAF9F5` | - |
| 1 件（Lv.1） | `#F5F2EB` | `#ECE7DC` | `#E6E2D8` |
| 2〜3 件（Lv.2） | `#EAE3D5` | `#E1D8C7` | `#E6E2D8` |
| 4 件以上（Lv.3） | `#DDD2BE` | `#D2C5AE` | `#E6E2D8` |

- 気分なし投稿のみの日: `#1D6F42` の丸ドット（`6px × 6px`）
- 件数バッジ（2件以上）: 背景 `rgba(255, 255, 255, 0.80)`、文字 `#1F2421`

### 1.3 ToDo 優先度バッジ色

| 優先度 | 値 | 文字・ドット・左ライン色 | 淡背景 | 枠線 |
|---|---|---|---|---|
| 高（High） | `high` | `#B85D4B` | `#FBF1EE` | `#E7CEC7` |
| 中（Medium） | `medium` | `#C49245` | `#FAF5EB` | `#E8DAC2` |
| 低（Low） | `low` | `#7A9482` | `#F1F5F2` | `#D1DDD5` |

### 1.4 ステータス・エラー・警告色

| 用途 | テキスト / ドット | 背景 | 枠線 |
|---|---|---|---|
| 同期完了（`synced`） | `#5B7B6F` | - | - |
| 同期中（`syncing`） | `#5B7B6F`（スピナー） | - | - |
| 未同期あり（`unsynced`） | `#9E722E` / ドット `#C49245` | - | - |
| ローカル（`local`） | `#9A978F` / ドット `#B8B4AC` | - | - |
| オフライン（`offline`） | `#9A685D` / ドット `#B85D4B` | - | - |
| 同期エラー / スキーマ不一致 | `#8E5332` / 見出し `#7B4526` | `#FDF6F0` | `#ECD7C9` |
| 削除ボタン / 危険操作 | `#B85D4B`（ホバー `#A04E3E`） | `#FDF6F3` | - |
| 期限切れ / 今日（緊急） | `#B85D4B` | `#FBF1EE` | `#E7CEC7` |

### 1.5 ブランドロゴ・Mood 5 虹アイコン専用色

- `BrandMark` タイル背景: `#F3EFE4`、外枠: `#E6E1D3`、方眼罫線: `#E6E1D4`
- `BrandMark` 3色アーチ: 外 `#2E2C29` / 中 `#5B7B6F` / 内 `#D49A5A`
- `MoodIcon` Level 5（アクティブ）: 外アーチ・右キラキラ `#D07A54` / 中アーチ・左キラキラ `#DFA46C` / 内アーチ `#5B7B6F`

---

## 2. タイポグラフィ

### 2.1 フォントファミリー

| 用途 | Web 指定 | Flutter 推奨（`google_fonts` 等） |
|---|---|---|
| 本文・UI 全般 | `'Noto Sans JP', -apple-system, BlinkMacSystemFont, sans-serif` | `Noto Sans JP` |
| ロゴ（`.font-brand`） | `'Playfair Display', 'Noto Serif JP', Georgia, serif`（weight `500`, letterSpacing `0.06em`） | `Playfair Display` |
| 見出しセリフ（`.font-serif-jp`） | `'Noto Serif JP', 'Playfair Display', Georgia, serif` | `Noto Serif JP` |
| サブブランドセリフ（`.font-serif-brand`） | `'Lora', 'Noto Serif JP', Georgia, serif` | `Lora` |
| 数値（日時・件数） | `font-variant-numeric: tabular-nums` | `FontFeature.tabularFigures()` |

### 2.2 主要な文字サイズ・行間

| 要素 | サイズ | 行間 | 太さ |
|---|---|---|---|
| ページ見出し（H1: 日記 / ToDo / 設定） | `16px` | - | Medium (`500`) |
| セクション見出し（今日のログ / 過去の今日 等） | `12.5px` | - | Medium (`500`), letterSpacing `0.04em` |
| モーダルタイトル | `15px` | - | Medium (`500`) |
| 入力テキスト（Composer） | `15px` | `1.75` | Regular (`400`) |
| ToDo 本文・日記カード本文 | `14.5px` | `1.6` | Regular (`400`) |
| `OnThisDayCard` プレビュー本文 | `13.5px` | `1.6` | Regular (`400`), 最大 3 行省略 |
| ボタン・日時トリガー | `12.5px`〜`13.5px` | `1.0` | Medium (`500`) |
| チップ・ピル（タグ / 期限 / 優先度 / 繰返） | `12px` | `1.0` | Regular (`400`) / 選択時 Medium (`500`) |
| メタ情報・バッジ・補助ラベル | `11px`〜`11.5px` | - | Regular / Medium |
| カレンダー凡例・操作ヒント | `10.5px` | - | Regular (`400`) |
| カレンダー件数バッジ | `9px` | `1.0` | Medium (`500`) |

---

## 3. 角丸・枠線・影・余白ルール

| 項目 | 値 | 使用箇所 |
|---|---|---|
| カード角丸（`.paper-card`） | `16px` | Composer・日記カード・ToDo リスト・カレンダー・`OnThisDayCard` |
| モーダル角丸（PC） | `18px` | 編集モーダル |
| ボトムシート角丸（スマホ） | 上のみ `24px` | 編集モーダル（画面下部からスライド） |
| 入力・サブカード角丸 | `12px`〜`14px` | ポップオーバー・`OnThisDayCard` 内白カード |
| セグメント切替角丸 | 外 `10px` / 内アクティブ `8px` | 日記⇄ToDo、未完了⇄完了 |
| チップ / バッジ / ボタン | `9999px`（ピル） / `10px` | タグ・期限・優先度・繰返・送信ボタン |
| 枠線の太さ | `1px`（極細・基本フラット） | 全カード・チップ・入力欄 |
| カードの影 | 基本なし（フラット） | `.paper-card`（`OnThisDayCard` のみ極薄 `0 1px 2px rgba(31,36,33,0.02)`） |
| ポップオーバー影 | `0 10px 28px rgba(35,34,32,0.10)` | 日時ダイアル・タグ候補 |
| アクションメニュー影 | `0 6px 18px rgba(35,34,32,0.08)` | `…` メニュー |
| 画面水平パディング | スマホ `16px` / タブレット `20px` / PC `32px` | `main` コンテナ |
| カード内側パディング | 横 `20px`、縦 `16px`〜`20px` | `.paper-card` |
| 最大幅 | スマホ/単一カラム `600px` / PC 2カラム `1100px`（`44fr : 56fr`, gap `40px`） | `HomeView` |

---

## 4. 主要 4 画面の構成と UI パーツ

共通シェル：
- **ヘッダー**: 左に `BrandMark`（`34px`）＋ `Logpia` ロゴ、右に同期ステータスバッジ（ローカル / 同期中… / 同期済み / 未同期あり / オフライン）。PC では中央にナビタブ表示。
- **ボトムナビ（スマホ）**: `Home`（丸＋） / `日記`（開いた本） / `ToDo`（丸チェック） / `設定`（歯車）。ToDo タブには未完了件数バッジ。

### 4.1 Home（ホーム）
- **ComposerCard**（PC は左カラム sticky、スマホは最上部）
  - 上段: 日時ピッカーボタン（`YYYY/MM/DD HH:mm ∨`）＋ 保存フィードバック ＋ `今` ピルボタン
  - 本文: 枠線なしテキストエリア ＋ 右下に音声入力ボタン（丸形 `#F1EFE9`）
  - モード切替セグメント: `日記` / `ToDo`
  - タグ行: よく使うタグ上位 5 個 ＋ 選択済み追加タグ ＋ `# タグを入力…`（オートコンプリート）
  - **日記モード時**: `気分（任意）` ラベル ＋ 5 段階天気アイコン（トグル式・未選択 `null`）
  - **ToDo モード時**: `期限` チップ（今日/明日/今週末/日付ダイアル）、`優先度` チップ（高/中/低）、`繰返` チップ（未設定時は `なし` 1個のピルで折りたたみ、タップで `なし / 毎日 / 毎週 / 毎月` を展開）
- **今日のToDo セクション**（対象が 0 件のときは折りたたみ非表示）
  - 最大 5 件表示（期限切れ・今日・優先度高・今日作成）。`すべて見る →` で ToDo タブへ。
  - `TodoRow`: 左端に優先度カラー縦ライン（`2.5px`）、丸チェックボタン（完了時アニメーション）、本文、メタ行（優先度・期限・繰返アイコン＋ラベル・完了日時 `完了 MM/DD HH:mm`・タグ）、`…` メニュー（編集/削除）。
- **今日のログ セクション**
  - 本日の日記カードを新しい順に一覧表示。`すべて見る →` で日記タブへ。
  - `DiaryCard`: 時刻、気分バッジ（設定時のみ）、本文、タグ、`…` メニュー（ポスト / 編集 / ToDo に変換 / 削除）。
- **過去の今日（OnThisDayCard）**
  - 「今日のログ」の下に控えめに配置。該当 0 件時はカード自体を非表示。
  - `先月の今日` / `去年の今日` の各グループにラベル・日付・件数・`この日の日記を見る →`・白カードプレビュー（最大 3 行）・複数件時の展開ボタン。

### 4.2 日記＆カレンダー（DiaryView）
- **月カレンダーカード（`DiaryCalendarCard`）**
  - 月切替ボタン、今月の記入率プログレスバー、折り畳み切替。
  - 日付セル: 件数に応じたウォームベージュ 3 段階ヒートマップ（`#F5F2EB` / `#EAE3D5` / `#DDD2BE`）、代表気分アイコン（気分なしのみなら `#1D6F42` ドット）、2 件以上で右上件数バッジ。
  - 下部: 凡例（`少 □□□ 多`）＋ 操作ヒント。
- **検索・フィルタ**（PC は右カラム最上部に配置）
  - キーワード検索、気分フィルタ（すべての気分 / 気分なし / 1〜5）、タグフィルタ。
- **AI 用にコピー** ボタン（表示中 / 今週 / 今月を選択してクリップボードへ）。
- **日記カード一覧**（日付選択時は該当日の新規作成導線を表示）。

### 4.3 ToDo（TodoView）
- **クイック追加カード**: 1 行入力 ＋ `追加` ボタン ＋ `期限` / `優先度` / `繰返`（折りたたみ）チップ。
- **切替タブ**: `未完了（N）` / `完了済み（N）`。
- **並び替え**: `期限順` / `優先度順` / `作成順`。
- **タグフィルタ**: 使用中のタグを横スクロール表示。
- **ToDo リスト**: `TodoRow` 一覧（完了済みは 50 件ずつ「さらに表示」）。完了済み項目には控えめに `完了 MM/DD HH:mm` を表示。

### 4.4 設定（SettingsView）
- **言語 / Language**: `JA / EN` 切替
- **Google 連携カード**: 接続アカウント表示、今すぐ同期、フォルダを開く、日記シートを開く、ToDo シートを開く、連携解除
- **タグ管理カード**: 追加・名前変更（重複時は統合）・並び替え・削除
- **ホーム画面に追加（PWA）** 案内（Web のみ）
- **控えめなシェアリンク**: `Logpia を X でシェアする`
- **法的リンク**: プライバシーポリシー / 利用規約

---

## 5. カスタム SVG アセット（`flutter_svg` そのまま使用可）

### 5.1 ブランドロゴ：方眼ノート＋3色虹アーチ（`BrandMark` / `36×36`）

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" fill="none">
  <defs>
    <clipPath id="brand-tile">
      <rect x="0.75" y="0.75" width="34.5" height="34.5" rx="8.5" />
    </clipPath>
  </defs>
  <rect x="0.75" y="0.75" width="34.5" height="34.5" rx="8.5" fill="#F3EFE4" stroke="#E6E1D3" stroke-width="1" />
  <g clip-path="url(#brand-tile)" stroke="#E6E1D4" stroke-width="0.6">
    <path d="M6 0v36M12 0v36M18 0v36M24 0v36M30 0v36" />
    <path d="M0 6h36M0 12h36M0 18h36M0 24h36M0 30h36" />
  </g>
  <g fill="none" stroke-width="1.7" stroke-linecap="round">
    <path d="M8.8 22.5a9.2 9.2 0 0 1 18.4 0" stroke="#2E2C29" />
    <path d="M11.7 22.5a6.3 6.3 0 0 1 12.6 0" stroke="#5B7B6F" />
    <path d="M14.6 22.5a3.4 3.4 0 0 1 6.8 0" stroke="#D49A5A" />
  </g>
</svg>
```

### 5.2 アプリアイコン版（`favicon.svg` / `64×64`）

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <defs>
    <clipPath id="lp-tile">
      <rect x="2" y="2" width="60" height="60" rx="15" />
    </clipPath>
  </defs>
  <rect x="2" y="2" width="60" height="60" rx="15" fill="#F3EFE4" stroke="#E6E1D3" stroke-width="2" />
  <g clip-path="url(#lp-tile)" stroke="#E6E1D4" stroke-width="1">
    <path d="M12 0v64M22 0v64M32 0v64M42 0v64M52 0v64" />
    <path d="M0 12h64M0 22h64M0 32h64M0 42h64M0 52h64" />
  </g>
  <g fill="none" stroke-width="3.2" stroke-linecap="round">
    <path d="M15.5 40.5a16.5 16.5 0 0 1 33 0" stroke="#2E2C29" />
    <path d="M21 40.5a11 11 0 0 1 22 0" stroke="#5B7B6F" />
    <path d="M26.5 40.5a5.5 5.5 0 0 1 11 0" stroke="#D49A5A" />
  </g>
</svg>
```

### 5.3 5段階天気（気分）アイコン（すべて `viewBox="0 0 24 24"`, `stroke-width="1.5"`）

> **アクティブ時の線色:** Level 1〜3 は `#232220`、Level 4 は `#5B7B6F`、Level 5 は各パス指定のカラー。非選択時は `#8A877F` 等。

#### Level 1：つらい / Rough（雨）
```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#232220" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
  <path d="M6.5 14.5H17.5a3.5 3.5 0 0 0 .5-6.96A5 5 0 0 0 8.2 6.4 3.7 3.7 0 0 0 6.5 14.5Z" />
  <path d="M8.5 17.6 7.7 20" />
  <path d="M12.4 17.6 11.6 20" />
  <path d="M16.3 17.6 15.5 20" />
</svg>
```

#### Level 2：いまいち / Low（くもり）
```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#232220" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
  <path d="M6.5 16.8H17.5a3.7 3.7 0 0 0 .55-7.36A5.2 5.2 0 0 0 8.1 8.1 3.9 3.9 0 0 0 6.5 16.8Z" />
</svg>
```

#### Level 3：ふつう / Okay（晴れ時々くもり）
```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#232220" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
  <path d="M13.85 7.45A3.2 3.2 0 0 1 19.2 9.8c0 1.05-.5 1.98-1.28 2.57" />
  <path d="M16 3.6v1.3" />
  <path d="m20.4 5.4-.95.95" />
  <path d="M22.2 9.8h-1.3" />
  <path d="m11.6 5.4.95.95" />
  <path d="M5.6 18.2H14.8a3.2 3.2 0 0 0 .45-6.36 4.5 4.5 0 0 0-8.6-.95 3.6 3.6 0 0 0-1.05 7.31Z" />
</svg>
```

#### Level 4：よい / Good（太陽）
```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#5B7B6F" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
  <circle cx="12" cy="12" r="3.9" />
  <path d="M12 3.8v1.8" />
  <path d="M12 18.4v1.8" />
  <path d="M3.8 12h1.8" />
  <path d="M18.4 12h1.8" />
  <path d="m6.2 6.2 1.3 1.3" />
  <path d="m16.5 16.5 1.3 1.3" />
  <path d="m17.8 6.2-1.3 1.3" />
  <path d="m7.5 16.5-1.3 1.3" />
</svg>
```

#### Level 5：最高 / Great（三重アーチの虹＋キラキラ）
```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
  <path d="M3.4 18a8.6 8.6 0 0 1 17.2 0" stroke="#D07A54" />
  <path d="M6.4 18a5.6 5.6 0 0 1 11.2 0" stroke="#DFA46C" />
  <path d="M9.4 18a2.6 2.6 0 0 1 5.2 0" stroke="#5B7B6F" />
  <path d="M18.6 4.8v2.4M17.4 6h2.4" stroke="#D07A54" />
  <path d="M5.4 5.8v2M4.4 6.8h2" stroke="#DFA46C" />
</svg>
```
