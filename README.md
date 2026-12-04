# asobe出席体調管理アプリ

- **本番環境（Cloudflare Workers + D1 + R2）**: [uedo-attendance-health.asobe.workers.dev](https://uedo-attendance-health.asobe.workers.dev/)
- **静的デモ版（Cloudflare Pages / `localStorage` 保存・ログイン不要）**: [asobe-attendance-demo.pages.dev](https://asobe-attendance-demo.pages.dev/)

利用者・職員・管理者・共通アカウントの権限に応じて出席予定、出席状況、5段階の体調、不調の内容・原因、面談希望、コメントを記録・管理するアプリケーションです。

## 静的デモ版について

DB（D1）や Google ログインなしで全画面・権限差を体験できる静的デモ版を `demo/` に用意し、Cloudflare Pages へ公開しています。

- **公開 URL**: https://asobe-attendance-demo.pages.dev/
- **データ保存**: お使いのブラウザの `localStorage`（キー：`asobe_attendance_demo_v1`）にのみ保存されます（他端末とは共有されません）。
- **権限切替**: 画面最上部の **DEMO バー** から `職員` / `管理者` / `利用者` / `共通アカウント` をワンクリックで切り替えられます。
- **データ初期化**: DEMO バーの `初期化` ボタンで、サンプルデータ（本日・前日・翌日のダミー記録）へいつでも戻せます。
- **構築・公開手順書**: [docs/demo-static-site-guide.md](docs/demo-static-site-guide.md)

### デモ版のローカル起動・再デプロイ

```sh
cd demo
npm install
npm run dev       # http://localhost:5176/
npm run build
cd ..
npx wrangler pages deploy demo/dist --project-name asobe-attendance-demo --branch main
```

## 構成

- `app/`: 本番画面、Google OAuth 認証（`/session`、`/auth/google`、`/auth/google/callback`、`/auth/logout`）、`/setting`、API
- `demo/`: 静的デモ版（Vite + React + `localStorage`、Cloudflare Pages 公開用）
- `db/schema.ts` と `drizzle/`: D1 のテーブル構造とマイグレーション
- `lib/`: Google OIDC・D1 セッション管理・体調5段階/症状定義
- `worker/`: Cloudflare Worker エントリポイント
- `wrangler.jsonc`: Cloudflare Workers / D1（`DB`） / R2（`BUCKET`）バインディング設定
- `docs/`: 各種仕様書・デモ版公開手順書

> **この公開リポジトリに本番の出席・体調・コメントのレコード、秘密鍵、ローカル環境変数は含めていません。**

## 本番版の開発・デプロイ

Node.js 22.13 以上を使用します。

```sh
npm ci
npx wrangler d1 migrations apply uedo-attendance-health-db --local
npm run dev
```

ローカル開発時（`localhost` / `127.0.0.1`）は `/session` 画面に開発環境限定の権限別ログイン（管理者・職員・利用者・共通アカウント）が表示されます（本番ビルドでは無効）。

### 本番ビルド・デプロイ

```sh
npm run build
npx wrangler d1 migrations apply uedo-attendance-health-db --remote
npx wrangler deploy --config dist/server/wrangler.json --keep-vars
```

### Google OAuth 設定（本番環境）

1. Google Cloud Console の OAuth 2.0 クライアント ID に承認済みリダイレクト URI `https://uedo-attendance-health.asobe.workers.dev/auth/google/callback` を登録します。
2. Cloudflare Workers の環境変数／シークレットに `GOOGLE_CLIENT_ID` と `GOOGLE_CLIENT_SECRET` を設定します。
