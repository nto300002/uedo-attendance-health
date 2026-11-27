# 上土出席体調管理アプリ

現行 Sites: [uedo-attendance-health.hherocl278.chatgpt.site](https://uedo-attendance-health.hherocl278.chatgpt.site/)

このリポジトリには、2026年11月27日時点の Sites ソースコードを登録しています。アプリは ChatGPT サインインを使用し、利用者・職員・管理者の権限に応じて出席予定、出席状況、体調、コメントを記録します。

## 構成

- `app/`: 画面、認証、API
- `db/schema.ts` と `drizzle/`: D1 のテーブル構造とマイグレーション
- `worker/`: Sites 用 Worker エントリポイント
- `.openai/hosting.json`: Sites プロジェクトと D1 バインディング

現行アプリの D1 テーブルは `users`、`entries`、`guest_entries` です。**この公開リポジトリに本番の出席・体調・コメントのレコードは含めていません。** ローカル環境変数、秘密鍵、生成物も登録対象外です。

## 開発

Node.js 22.13 以上を使用します。

```sh
npm ci
npm run dev
npm run build
```

本番 Sites のデータと認証ヘッダーはローカルのビルドには含まれません。デプロイ時はサイト固有の D1 と認証設定を確認してください。
