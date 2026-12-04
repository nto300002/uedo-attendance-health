# asobe出席体調管理アプリ 静的デモ版（localStorage）公開手順書

- **対象アプリ**: asobe出席体調管理アプリ（`uedo-attendance-health`）
- **作成日**: 2026-12-04
- **方針**: DB（Cloudflare D1）および Google OAuth を使わず、ブラウザの **`localStorage`** のみで動作する完全静的サイト（SPA）として構築・公開する。

---

## 1. 全体方針と本番版との違い

| 項目 | 本番版（現行） | 静的デモ版（本手順書） |
| :--- | :--- | :--- |
| **ホスティング** | Cloudflare Workers（SSR + API） | **Cloudflare Pages**（推奨）または GitHub Pages |
| **データ保存先** | Cloudflare D1（SQLite） | ブラウザの **`localStorage`**（端末内完結） |
| **認証・ログイン** | Google OAuth 2.0 + D1 セッション | なし（画面上部の **デモ用権限切替バー** でワンクリック切替） |
| **初期データ** | 空 DB から運用開始 | 初回アクセス時にサンプル利用者・体調データを自動投入 |
| **データ初期化** | — | ヘッダーの **「デモデータをリセット」** でいつでも初期状態へ復元 |

### 構成の推奨パターン
現行の本番リポジトリは `vinext` + `@cloudflare/vite-plugin`（Worker SSR ビルド）のため、静的 SPA ビルドと設定が競合しやすい。
本番環境に影響を与えないよう、以下のいずれかで分離することを推奨する：
- **推奨 A（別ディレクトリ）**: リポジトリ内に `demo/` ディレクトリ（または別リポジトリ `asobe-attendance-demo`）を作成し、純粋な `Vite + React + Tailwind` プロジェクトとして静的ビルド（`dist/`）を生成する。
- **推奨 B（別ブランチ）**: `demo-static` ブランチを切って静的 SPA 用に組み替える。

---

## 2. 実装手順（ステップ・バイ・ステップ）

### Step 1：静的 SPA プロジェクトの土台作成

`demo/`（または新規ディレクトリ）を作成し、サーバー依存（`vinext`, `next`, `drizzle-orm`, `@cloudflare/vite-plugin`）を除いた最小構成を用意する。

```sh
mkdir asobe-attendance-demo
cd asobe-attendance-demo
npm init -y
npm install react react-dom lucide-react
npm install -D vite @vitejs/plugin-react typescript @types/react @types/react-dom tailwindcss @tailwindcss/postcss
```

- `vite.config.ts` を作成（GitHub Pages の場合は `base: "/リポジトリ名/"` を指定、Cloudflare Pages の場合は `base: "/"`）：
  ```ts
  import { defineConfig } from "vite";
  import react from "@vitejs/plugin-react";

  export default defineConfig({
    plugins: [react()],
    base: "/",
  });
  ```
- `index.html` に検索エンジン除外（任意）とタイトルを設定：
  ```html
  <!doctype html>
  <html lang="ja">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <meta name="robots" content="noindex, nofollow" />
      <title>asobe出席体調管理アプリ（デモ版）</title>
    </head>
    <body>
      <div id="root"></div>
      <script type="module" src="/src/main.tsx"></script>
    </body>
  </html>
  ```

---

### Step 2：既存 UI・共通ロジック・背景アセットのコピー

現行リポジトリから以下のファイルをそのまま流用する：

| コピー元（現行） | コピー先（デモ版） | 備考 |
| :--- | :--- | :--- |
| `public/atelier-bg.jpg` | `public/atelier-bg.jpg` | アトリエ背景画像 |
| `public/favicon.svg` | `public/favicon.svg` | ファビコン |
| `app/globals.css` | `src/globals.css` | スタイル一式そのまま流用 |
| `lib/health.ts` | `src/lib/health.ts` | 5 段階スコア・自律神経関連症状リスト |
| `app/health-fields.tsx` | `src/components/health-fields.tsx` | 体調フォーム・モーダル（変更不要） |
| `app/dashboard.tsx` | `src/components/dashboard.tsx` | `fetch("/api/...")` を `demoStore` 呼び出しへ置換 |
| `app/manager-board.tsx` | `src/components/manager-board.tsx` | 同上 |
| `app/kiosk-board.tsx` | `src/components/kiosk-board.tsx` | 同上 |
| `app/setting/setting-client.tsx` | `src/components/setting-client.tsx` | 同上 |

---

### Step 3：`localStorage` データ層（`src/lib/demo-store.ts`）の作成

DB（D1）と API Routes の役割をすべて `localStorage` で完結させるモジュールを作成する。

#### 3-1. 保存キーとデータ構造
- キー名：`asobe_attendance_demo_v1`
- 保存 JSON 構造：
  ```ts
  type DemoState = {
    version: 1;
    currentRole: "staff" | "admin" | "participant" | "kiosk";
    users: AppUser[];        // 職員・管理者・利用者・共通端末アカウント
    entries: Entry[];        // 勤怠・体調・面談希望・health_source
    guestEntries: GuestEntry[]; // 未登録ゲスト勤怠
  };
  ```

#### 3-2. 初期サンプルデータ（シード）
初回アクセス時（`localStorage` が空のとき）に、当日日付（`new Date()`）基準で以下を自動投入すると、開いた瞬間に全機能を体験できる：
- **職員（`staff`）**: `佐藤 職員`
- **管理者（`admin`）**: `鈴木 管理者`
- **共通アカウント（`kiosk`）**: `共通端末`
- **利用者（`participant`）**:
  - `山田 太郎`：本日 `2/5 悪い`・`頭痛・頭重感`・`面談希望あり`（`health_source: "kiosk"`）
  - `田中 花子`：本日 `5/5 とても良い`・備考 `元気に作業中です`（`health_source: "personal"`）
  - `高橋 健太`：本日 `通所予定`・体調未入力

#### 3-3. 現行 API → `demoStore` 関数マッピング

| 現行 API | デモ版関数（`src/lib/demo-store.ts`） | 再現する仕様 |
| :--- | :--- | :--- |
| `GET /api/data` | `getData(month, target)` | `admin` は `health_source === "kiosk"` をマスク、`staff` は全件表示 |
| `PUT / PATCH / DELETE /api/entries` | `saveEntry` / `saveTodayHealth` / `deleteEntry` | 体調のみ削除時に通所予定・出席・コメントを保持 |
| `PUT / DELETE /api/attendance` | `saveAttendance` / `deleteAttendance` | 勤怠削除時に体調データが残っていれば行を保持 |
| `GET /api/kiosk/members` | `getKioskMembers(date)` | `participant` の `{ id, name, hasTodayKioskHealth }` のみ返却 |
| `POST / DELETE /api/kiosk/health` | `saveKioskHealth` / `deleteKioskHealth` | `health_source: "kiosk"` で保存・削除 |
| `GET / POST / PATCH / DELETE /api/users` | `getUsers` / `addUser` / `updateUser` / `deleteUser` | 自分の権限変更禁止、`staff` は `staff` 昇格のみ許可 |
| `GET /api/setting/health` | `getSettingHealth(date)` | `staff` は全件、`admin` は `kiosk` 経由を非表示 |
| — | `resetDemoData()` | `localStorage.removeItem(KEY)` してシードデータを再生成 |

---

### Step 4：デモ用ヘッダーバー＆画面切替（ルーティング）の実装

静的サイトでは `<a href="/setting">` をそのまま使うとリロード時に 404 になるため、`src/App.tsx` 内で以下のように制御する：

1. **画面切替**:
   - `page` state（`"home" | "setting"`）または `window.location.hash`（`#/`・`#/setting`）で切り替え。
   - `currentRole === "kiosk"` のときは `KioskBoard`（カレンダー非表示・入力専用）、それ以外は `Dashboard` を表示。
2. **デモ専用コントロールバー（画面最上部に固定表示）**:
   - 注意文：「**デモ版**：入力データはお使いのブラウザ（localStorage）にのみ保存されます。」
   - **権限切替ボタン**: `職員` / `管理者` / `利用者` / `共通アカウント`（クリックで即座に表示が切り替わり、権限差・プライバシー制御を体験可能）
   - **リセットボタン**: `デモデータを初期化`（確認ダイアログ後に初期サンプル状態へ戻す）

---

### Step 5：ローカルでのビルド＆動作確認

```sh
npm run build
npm run preview
```

確認項目：
- [ ] `職員` モードでカレンダー上の `⚠️` / `?` / `💬` とホバーポップオーバー、`/setting` の全利用者体調一覧が表示されること
- [ ] `管理者` モードへ切り替えると、`kiosk` 経由（山田 太郎）の体調が非表示になること
- [ ] `利用者` モードで下部固定「今日の体調を入力」モーダルから保存・削除でき、ページリロード後も `localStorage` から復元されること
- [ ] `共通アカウント` モードでカレンダーが表示されず、氏名プルダウンから送信・20 秒自動リセットが動作すること
- [ ] 「デモデータを初期化」で初期状態に戻ること
- [ ] ブラウザのネットワークタブで `/api/*` への失敗リクエストが 0 件であること

---

### Step 6：静的サイトとして公開（デプロイ）

#### 方法 A：Cloudflare Pages（推奨・既存アカウントで最短公開）

すでにログイン済みの `wrangler` を使って、コマンド 1 回で静的サイトを公開できる：

```sh
# 初回のみプロジェクト作成（任意・deploy 時に自動作成も可）
npx wrangler pages project create asobe-attendance-demo --production-branch main

# dist/ を公開
npx wrangler pages deploy dist --project-name asobe-attendance-demo
```

公開完了後、以下の形式の URL が発行される：
- `https://asobe-attendance-demo.pages.dev`

#### 方法 B：GitHub Pages

1. `vite.config.ts` の `base` を `"/<リポジトリ名>/"` に設定する（`public/atelier-bg.jpg` の参照も CSS 内で相対パス `./atelier-bg.jpg` に調整）。
2. `npm run build` 後、`dist/` を `gh-pages` ブランチへ push（または GitHub Actions の `actions/deploy-pages` を使用）し、リポジトリの `Settings > Pages` を有効化する。

---

## 3. 公開前の注意事項・チェックリスト

- **機密情報の混入防止**: 実在の利用者名・メールアドレス・本番 D1 のレコード・Google OAuth シークレットをデモ版に一切含めないこと。
- **データ永続性の明示**: デモ版のデータは閲覧者のブラウザ（`localStorage`）のみに保存され、別端末や他ユーザーとは共有されない旨をデモバーに明記すること。
- **検索エンジン対策**: 限定公開デモとして運用する場合は `index.html` の `<meta name="robots" content="noindex, nofollow" />` を維持すること。
- **本番版との混同防止**: タイトル・ヘッダーに「デモ版」バッジを付け、本番 URL（`uedo-attendance-health.asobe.workers.dev`）と一目で区別できるようにすること。
