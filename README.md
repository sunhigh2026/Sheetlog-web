# SheetLog Web

Androidアプリ「**SheetLog**」と Googleスプレッドシートのデータ構造を100%共有する、軽量なWebアプリ（PWA）版 **SheetLog Web** です。  
**Cloudflare Workers（Static Assets、完全無料枠・データベース不使用）** で動作し、日記やToDoの本文は開発者サーバーを一切経由せず、ブラウザから直接 Google Drive API / Google Sheets API へ通信します。

---

## 主な特徴

- **0円運用・データベースレス構成**
  - フロントエンド：Vite + React + TypeScript + Tailwind CSS（Workers Static Assets で `./dist` を配信）
  - サーバー側：`worker/index.ts`（単一ES Module Worker。`/api/auth/*` の Google OAuth トークン交換・更新リレー専用、その他は `env.ASSETS.fetch(request)` へフォールバック）
  - リフレッシュトークンは `COOKIE_SECRET` による **AES-256-GCM 暗号化** を行い、`HttpOnly` / `Secure` / `SameSite=Lax` Cookie としてユーザー端末のみに保持します（`http://localhost` / `http://127.0.0.1` のローカル開発時のみ `Secure` を付与しません）。
- **Android版「SheetLog」100%互換のスプレッドシート構成**
  - フォルダ：`SheetLog`
  - 日記（年別自動作成）：`SheetLog YYYY`（シート名 `Diary`）
    - A〜F列：`日付 (YYYY-MM-DD)` / `時刻 (HH:mm)` / `曜日 (月〜日)` / `気分 (1〜5の数値)` / `タグ (カンマ区切り)` / `本文`
  - ToDo（年をまたいで1ファイル）：`SheetLog ToDo`（シート名 `ToDo`）
    - A〜F列：`作成日時 (YYYY-MM-DD HH:mm)` / `状態 (未完了/完了)` / `優先 (Must/Normal)` / `期限 (YYYY-MM-DD/なし)` / `タグ` / `内容`
  - 全書き込みで `valueInputOption: "RAW"` を指定し、`気分` は数値型として送信します。新規作成シートには `warningOnly: true` の保護範囲を自動設定します。
- **マルチデバイス安全同期**
  - Googleスプレッドシートをマスターとし、新規記録は `values.append`（末尾1行追記）、編集・完了切替は対象行のみの `values.update` を使用します（全消去上書きは行いません）。
  - 起動時は `localStorage` キャッシュから0秒で初期描画し、裏側で最新シートと同期します。
- **未ログイン試用モード＆安全な初回統合**
  - Googleログイン前でもローカル保存で全UI（日記・今日のToDo・万年筆完了アニメーション・検索）を試せます。
  - 初回Google連携時にローカル試用データがある場合は、既存シートを上書きせず「ドライブに追記して統合」または「破棄」を選択できます。

---

## セットアップ手順

### 1. Google Cloud Console で OAuth 2.0 クライアントを作成

1. [Google Cloud Console](https://console.cloud.google.com/) でプロジェクトを作成または選択します。
2. **APIとサービス → ライブラリ** から以下の2つを有効化します：
   - **Google Drive API**
   - **Google Sheets API**
3. **OAuth 同意画面** を構成します（スコープに `https://www.googleapis.com/auth/drive.file`、および最小プロフィール `openid`, `email`, `profile` を含めます）。
4. **認証情報 → 認証情報を作成 → OAuth クライアント ID** で「ウェブ アプリケーション」を作成し、承認済みのリダイレクト URI に以下を登録します：
   - ローカル開発用（`npm run dev:worker` / `wrangler dev`）：`http://localhost:8787/api/auth/callback`
   - ローカル開発用（任意：Vite `npm run dev` ＋ `/api` プロキシ併用時）：`http://localhost:5173/api/auth/callback`
   - 本番用（Cloudflare Workers）：`https://<worker名>.<アカウントサブドメイン>.workers.dev/api/auth/callback`
5. 発行された `GOOGLE_CLIENT_ID` と `GOOGLE_CLIENT_SECRET` を控えます。

### 2. 環境変数の設定

`.dev.vars.example` をコピーして `.dev.vars` を作成します（`.dev.vars` は `.gitignore` 済みです）。

```bash
cp .dev.vars.example .dev.vars
```

`.dev.vars` に以下を設定します：

```dotenv
GOOGLE_CLIENT_ID="your-google-client-id.apps.googleusercontent.com"
GOOGLE_CLIENT_SECRET="your-google-client-secret"
COOKIE_SECRET="32バイト相当のランダム文字列"
```

`COOKIE_SECRET` は以下のコマンド等で生成できます：

```bash
openssl rand -base64 32
```

### 3. ローカル起動

#### Workers を含めたフル動作確認（推奨・Googleログイン含む）

```bash
npm install
npm run dev:worker
```

`npm run build && wrangler dev` が実行され、ブラウザで `http://localhost:8787` を開くと静的アセットと `/api/auth/*` を含めて動作します。

#### Vite HMR 開発サーバー＋`wrangler dev` の併用

別ターミナルで `npm run dev:worker`（ポート `8787`）を起動した状態で以下を実行すると、`vite.config.ts` の `/api` プロキシ（`Host` ヘッダー維持）経由で `http://localhost:5173` から OAuth 認証を含めて開発できます（ローカル試用モードのみの場合は `npm run dev` 単体でも起動できます）。

```bash
npm run dev
```

### 4. Cloudflare Workers へのデプロイ

#### A. CLI からデプロイする場合

1. Cloudflare にログインします（初回のみ）：
   ```bash
   npx wrangler login
   ```
2. 本番シークレットを登録します：
   ```bash
   npx wrangler secret put GOOGLE_CLIENT_ID
   npx wrangler secret put GOOGLE_CLIENT_SECRET
   npx wrangler secret put COOKIE_SECRET
   ```
3. ビルド＆デプロイを実行します：
   ```bash
   npm run deploy
   ```

#### B. Git 自動デプロイ（Cloudflare Workers Builds）を使う場合

1. Cloudflare ダッシュボードから **Workers & Pages → Create → Import a repository** で GitHub リポジトリを接続します。
2. ビルド設定：
   - **Build command**: `npm run build`
   - **Deploy command**: `npx wrangler deploy`
3. Worker の **Settings → Variables and Secrets** に以下の3つを **Secret** として登録します：
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `COOKIE_SECRET`

#### デプロイ後の仕上げ

発行された Worker URL に `/api/auth/callback` を付けた形式（例：`https://sheetlog-web.<アカウントサブドメイン>.workers.dev/api/auth/callback`）を Google Cloud Console の「承認済みのリダイレクト URI」に登録すれば完了です。

---

## ディレクトリ構成

```text
├── worker/
│   ├── index.ts                 # Cloudflare Worker 本体（/api/auth/* ルーティング + ASSETS フォールバック）
│   └── tsconfig.json
├── public/
│   ├── manifest.json            # PWA マニフェスト (#F7F6F2)
│   ├── sw.js                    # 軽量 Service Worker
│   └── favicon.svg / icon-*.png
├── src/
│   ├── components/              # Header, BottomNav, ComposerCard, TodoRow, DiaryCard, MoodIcons, Modals
│   ├── hooks/                   # useSheetLog, useSpeechRecognition
│   ├── services/                # authClient, googleSheets, storage
│   ├── types/sheetlog.ts        # Android版互換データ型定義
│   ├── utils/date.ts            # 日付・曜日・連続記録・今日のToDo抽出ロジック
│   └── views/                   # HomeView, DiaryView, TodoView, SettingsView
├── .dev.vars.example
├── vite.config.ts               # /api -> http://localhost:8787 プロキシ設定
└── wrangler.jsonc               # Cloudflare Workers (Static Assets) 設定
```
