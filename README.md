# asobe出席体調管理アプリ

本番環境（Cloudflare Workers）: [uedo-attendance-health.asobe.workers.dev](https://uedo-attendance-health.asobe.workers.dev/)

利用者・職員・管理者の権限に応じて出席予定、出席状況、5段階の体調、不調の内容・原因、面談希望、コメントを記録・管理するアプリケーションです。ChatGPT Sites から Cloudflare Workers + D1 + R2 + Google OAuth へ移行しています。

## 構成

- `app/`: 画面、Google OAuth 認証（`/session`、`/auth/google`、`/auth/google/callback`、`/auth/logout`）、API
- `db/schema.ts` と `drizzle/`: D1 のテーブル構造とマイグレーション（`users`、`entries`、`guest_entries`、`app_sessions`、`oauth_states`）
- `lib/`: Google OIDC・D1 セッション管理・体調5段階/症状定義
- `worker/`: Cloudflare Worker エントリポイント
- `wrangler.jsonc`: Cloudflare Workers / D1（`DB`） / R2（`BUCKET`）バインディング設定
- `docs/health-checkin-spec.md`: 体調管理機能（5段階評価・不調内容・面談希望・⚠️ アラート）の仕様書

> **この公開リポジトリに本番の出席・体調・コメントのレコード、秘密鍵、ローカル環境変数は含めていません。**

## 開発・デプロイ

Node.js 22.13 以上を使用します。

```sh
npm ci
npx wrangler d1 migrations apply uedo-attendance-health-db --local
npm run dev
```

ローカル開発時（`localhost` / `127.0.0.1`）は `/session` 画面に開発環境限定の権限別ログイン（管理者・職員・利用者）が表示されます（本番ビルドでは無効）。

### 本番ビルド・デプロイ

```sh
npm run build
npx wrangler d1 migrations apply uedo-attendance-health-db --remote
npx wrangler deploy --config dist/server/wrangler.json --keep-vars
```

### Google OAuth 設定（本番環境）

1. Google Cloud Console の OAuth 2.0 クライアント ID に承認済みリダイレクト URI `https://uedo-attendance-health.asobe.workers.dev/auth/google/callback` を登録します。
2. Cloudflare Workers の環境変数／シークレットに `GOOGLE_CLIENT_ID` と `GOOGLE_CLIENT_SECRET` を設定します。
