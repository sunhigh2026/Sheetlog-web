# SheetLog Web

「**アプリが終わっても、日記は終わらない。**」  
自分の Google スプレッドシートに自動で貯まる、無料・広告なし・データベースレスの日記＆ToDoアプリ（PWA）です。

---

## ルーティング構成（Cloudflare Workers Static Assets）

- `/`：ランディングページ（LP）
- `/app`：SheetLog アプリ本体（Home・日記・ToDo・設定）
- `/privacy`：プライバシーポリシー
- `/terms`：利用規約
- `/api/auth/*`：Google OAuth 2.0 認証（`login` / `callback` / `me` / `logout`）
- `/api/sync/*`：Googleドライブ・年別スプレッドシート同期中継（`pull` / `push`）

---

## Googleスプレッドシート構造（A〜H列・年別ファイル）

マイドライブ直下の `SheetLog` フォルダ内に、対象年ごとの `SheetLog YYYY`（例：`SheetLog 2026`）を自動作成します。

| 列 | ヘッダー | 日記 | ToDo |
| --- | --- | --- | --- |
| A | `ID` | UUID | UUID |
| B | `日時` | `YYYY-MM-DD HH:mm` | `YYYY-MM-DD HH:mm` |
| C | `種別` | `日記` | `ToDo` |
| D | `本文` | 本文 | 内容 |
| E | `タグ` | カンマ区切り | カンマ区切り |
| F | `気分・状態` | `1〜5`（数値） | `未完了` / `完了` |
| G | `期限` | 空 | `YYYY-MM-DD`（未設定は空） |
| H | `優先度` | 空 | `高` / `中` / `低`（互換読込：`high` / `medium` / `low`） |

---

## セットアップ手順

### 1. Google Cloud Console の OAuth 設定

1. **Google Drive API** と **Google Sheets API** を有効化します。
2. OAuth 同意画面に最小スコープ `https://www.googleapis.com/auth/drive.file` および `openid`, `email`, `profile` を設定します。
3. OAuth クライアント ID（ウェブ アプリケーション）の **承認済みのリダイレクト URI** に登録します：
   - ローカル（`npm run dev:worker` / `wrangler dev`）：`http://localhost:8787/api/auth/callback`
   - ローカル（任意：Vite `/api` プロキシ併用時）：`http://localhost:5173/api/auth/callback`
   - 本番（Cloudflare Workers）：`https://<worker名>.<アカウントサブドメイン>.workers.dev/api/auth/callback`

### 2. Cloudflare Secrets / `.dev.vars`

| 変数名 | 用途 |
| --- | --- |
| `GOOGLE_CLIENT_ID` | OAuth 2.0 クライアントID |
| `GOOGLE_CLIENT_SECRET` | OAuth 2.0 クライアントシークレット |
| `COOKIE_SECRET` | セッションCookieのAES-256-GCM暗号化キー（**32文字以上必須**、`openssl rand -base64 32` 等） |

任意（フロントエンドビルド時環境変数）：

| 変数名 | 用途 |
| --- | --- |
| `VITE_SITE_URL` | 本番オリジン（例：`https://sheetlog.example.com`）。指定時は `og:image` / `twitter:image` を絶対URL化し、`og:url` を挿入 |
| `VITE_CONTACT_EMAIL` | プライバシーポリシーのお問い合わせ先メールアドレス（未指定時は GitHub Issues を表示） |

ローカル開発では `.dev.vars.example` を `.dev.vars` へコピーして設定し、本番では `npx wrangler secret put <KEY>`（または Cloudflare ダッシュボード）で登録します。

### 3. ローカル起動・デプロイ

```bash
npm install
npm test             # ユニットテスト（Vitest）
npm run dev:worker   # ビルド＋wrangler dev（http://localhost:8787）
npm run dev          # Vite 開発サーバー（/api は localhost:8787 へプロキシ）
npm run deploy       # ビルド＋wrangler deploy
```
