# 共通アカウント＋個人4桁PIN 利用者切り替え機能 仕様書（案1）

- **対象アプリ**: 上土出席体調管理アプリ（`uedo-attendance-health`）
- **作成日**: 2026-12-02
- **更新日**: 2026-12-02（セキュリティ・コードベース突合レビュー全項目反映）
- **ステータス**: 仕様確定（実装準備完了）

---

## 1. 目的・概要・既存構成との置き換え方針

1 つの共通 Google メールアドレス（`kiosk` ロール）でログインした端末上で、複数の利用者が **Google 再ログインの手間なく** 各自の勤怠・体調を管理できるようにする。
その際、**個人ごとの 4 桁 PIN（暗証番号）** と **サーバー側セッション管理＋自動ロック** を組み合わせることで、**同じ端末・同じメールアドレスを共用しても他人の勤怠・体調・備考・面談希望を一切閲覧・改ざんできない** 仕組みを実現する。

### 既存 `KioskBoard` の置き換え方針
- `role === "kiosk"` のホーム画面（`/`）は、旧来の入力専用 `KioskBoard`（および `/api/kiosk/health`）から **今回の「PIN 認証付きカレンダー＋利用者切り替え UI」へ全面置き換え** する。
- 従来の個人 Google ログイン（`participant`）、職員（`staff`）、管理者（`admin`）、および `/setting`（`体調管理` / `権限付与` タブ）はそのまま維持する。

---

## 2. 画面・UX 仕様

### 2-1. カレンダー上部中央の「利用者切り替え」ボタン

カレンダーカードのヘッダー（`.calendar-top`）を 3 カラム構成とし、**中央部** に利用者切り替えボタンを配置する：

```text
[ CALENDAR / 2026年 12月 ]   [ 👤 山田 太郎（切り替え） ] [ 🔒 終了 ]   [ <  今日  > ]
```

- **レスポンシブ対応**: `640px` 以下のモバイル幅では `.calendar-top` を 2 段折り返し（`flex-wrap: wrap`）にし、年月・切り替えボタン・月移動が崩れないレイアウトとする。
- **未選択（ロック中）の状態**:
  - 中央ボタン：`👤 利用者を選択`
  - カレンダー・右側パネル・下部「今日の体調を入力」ボタンは **データ非表示（ロック案内カード）** とし、誰の記録も表示しない。
- **認証済み（利用者選択中）の状態**:
  - 中央ボタン：`👤 {氏名}（切り替え）`（クリックで切り替えモーダルを開く）
  - 補助ボタン：`🔒 終了`（ワンタップで即座に未選択・ロック状態へ戻す）
  - 選択された利用者のカレンダー（通所予定・出席状況・体調記録）・右側パネル・下部「今日の体調を入力」ボタンへ即座に切り替わる。

### 2-2. 利用者切り替えモーダル

中央の「利用者を選択 / 切り替え」ボタンをクリックするとモーダルが開く。

1. **履歴からワンタップ選択**:
   - この端末で最近利用した利用者を `{ userId, name }` 形式で `localStorage` に保存（最大 10 件、**PIN は絶対に保存しない**）。
   - 名簿から削除済みの `userId` は一覧取得時に自動除外する。
   - 履歴チップをタップすると対象利用者（`userId`）が即選択される。
2. **氏名の絞り込み＋名簿選択（`userId` 確定）**:
   - `/setting` で事前登録された `participant` 名簿から選択する（テキスト絞り込み入力＋名簿プルダウン／リスト選択で `userId` を確定し、同姓同名の衝突を防ぐ）。
   - 未登録の氏名による自動作成は行わない。
3. **4 桁 PIN の入力（半角数字 4 桁・マスク表示）**:
   - **初回利用時（PIN 未設定の利用者）**:
     - 「初回のため 4 桁の暗証番号（PIN）を設定してください」と案内し、**PIN（4 桁）＋確認用 PIN（4 桁）** を入力して登録・そのまま切り替え完了。
     - ※ 運用前提：初回 PIN 設定は職員立ち会いを推奨し、万一の誤設定・先取り時は `/setting` の「PIN リセット」で即時復旧する。
   - **2 回目以降（PIN 設定済み）**:
     - **4 桁 PIN** を入力し、`切り替える` を押下 → サーバー側検証が通ると即座にその利用者の画面へ切り替わる。
   - **誤入力ロック（ブルートフォース対策）**:
     - 同一利用者に対して PIN を **5 回連続で間違えた場合、5 分間ロック** する（職員・管理者による PIN リセットで即時解除可能）。

### 2-3. 自動ロック・状態クリア・アプリ内への案内記載

- **自動ロック（3 分間無操作）**:
  - 最終操作（クリック・タッチ・キー入力）から **3 分間無操作** で自動的にロック API を呼び出し、未選択（ロック）状態へ戻す。
  - サーバー側（D1 `app_sessions`）にも有効期限（最終通信から 3 分）を持たせ、期限切れ後の API リクエストは `423 Locked` で拒否する。
- **ロック・期限切れ時のフロント state 即時クリア【必須】**:
  - 自動ロック・手動 `🔒 終了`・API からの `423 Locked` 受信時は、React 側の `entries` / `draft` / `todayEntry` / 開いているモーダル状態を **即座に全クリア** し、画面上に直前の利用者の情報が残らないようにする。
- **アプリ画面内への明記（必須）**:
  - 利用者切り替えモーダル内およびロック中／認証中エリアに以下を明記する：
    - 「セキュリティ保護のため、**3 分間操作がない場合は自動的にロック（利用者未選択）されます**。」
    - 「事前に登録された氏名から選択してください（一覧にない場合は職員・管理者へお声がけください）。」

---

## 3. セキュリティ・データモデル設計

### 3-1. D1 マイグレーション案（`drizzle/0005_member_pin.sql`）

```sql
ALTER TABLE `users` ADD COLUMN `pin_hash` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `users` ADD COLUMN `pin_salt` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `users` ADD COLUMN `pin_failed_attempts` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `users` ADD COLUMN `pin_locked_until_ms` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `app_sessions` ADD COLUMN `active_member_id` text;
--> statement-breakpoint
ALTER TABLE `app_sessions` ADD COLUMN `active_member_expires_at_ms` integer;
```

- **PIN バリデーション・ハッシュ化・比較**:
  - サーバー側で `/^\d{4}$/`（半角数字 4 桁）を厳密に検証する。
  - Web Crypto API の `PBKDF2 (SHA-256, 100,000 iterations)`（Cloudflare Workers の上限値ちょうど）＋ ユーザーごとのランダムソルト（16 バイト）でハッシュ保存する。
  - 検証時のハッシュ比較は既存の `lib/google-oidc-core.mjs` の **`constantTimeEqual`** を使用し、タイミング攻撃を防止する。
  - 初回 PIN 登録は **`WHERE id = ? AND pin_hash = ''`** の条件付き `UPDATE` で実行し、同時登録の競合を防止する。

### 3-2. `pin_hash` / `pin_salt` の完全非露出【重大・必須】

- **`SELECT * FROM users` を全 API（`/api/users`, `/api/data`, `getCurrentUser` 等）から廃止** し、取得カラムを明示列挙する：
  - `id, email, name, role, created_at, (CASE WHEN pin_hash != '' THEN 1 ELSE 0 END) AS has_pin`
- **`pin_hash`・`pin_salt` は API レスポンス・SSR props のいずれにも一切含めない**（4 桁 PIN のオフライン総当たりリスクを完全に排除）。

### 3-3. サーバー側アクセス制御とセッション維持

- `kiosk` セッションから `GET /api/data` や `PUT / PATCH / DELETE /api/entries` が呼ばれた場合、**クライアントから送られた `userId` を信用せず、必ずサーバー側の `app_sessions.active_member_id`（かつ `active_member_expires_at_ms > now`）のみを操作対象とする**。
- `active_member_id` が未設定または期限切れの場合は `423 Locked` を返し、他人のデータは一切返却しない。
- 有効なリクエストを受け付けるたびに `active_member_expires_at_ms = now + 3分` をスライディング延長する。
- **共用端末セッションの 7 日期限切れ防止**: `POST /api/kiosk/unlock` 成功時に `app_sessions.last_activity_ms = now` も併せて更新し、毎日使われている共用端末が意図せず Google ログアウトされないようにする。
- 共通アカウントセッションから保存された体調記録には引き続き **`health_source = 'kiosk'`** を付与し、「職員は閲覧可・管理者は共通アカウント入力分の体調を閲覧不可」ルールを維持する。

---

## 4. API 設計

| エンドポイント | 対象ロール | 役割 |
| :--- | :--- | :--- |
| `GET /api/kiosk/members` | `kiosk` | 切り替えモーダル用の名簿一覧（`{ id, name, hasPin }` のみ返却。メール・PIN・勤怠・体調は一切返さない） |
| `POST /api/kiosk/unlock` | `kiosk` | `{ userId, pin, confirmPin? }`（`userId` 必須）を検証（初回は条件付き UPDATE で PIN 登録）し、`app_sessions.active_member_id`・3 分期限・`last_activity_ms` を更新 |
| `POST /api/kiosk/lock` | `kiosk` | `app_sessions.active_member_id = NULL, active_member_expires_at_ms = NULL` にして即時ロック |
| `GET /api/data` | 全ロール（`kiosk` は unlock 中のみ） | `kiosk` 時は `active_member_id` の月間記録のみ返却（ロック中は `locked: true` と空データのみ返却） |
| `PUT / PATCH / DELETE /api/entries` | 全ロール（`kiosk` は unlock 中のみ） | `kiosk` 時は `active_member_id` として保存・削除（体調は `health_source = 'kiosk'`、ロック中は `423`） |
| `POST /api/users/reset-pin` | `admin` / `staff` | PIN を忘れた利用者の `pin_hash` / `pin_salt` / 失敗回数 / ロック時刻をリセットし、同時に **`app_sessions` でその利用者が開いているセッションも強制ロック** |

---

## 5. 管理画面（`/setting`）での運用サポート

- `/setting` の **`権限付与` タブ** の各利用者行に、`has_pin === 1` の場合 **`PIN リセット`** ボタンを表示する（`admin` / `staff` が実行可能）。
- PIN リセットを実行すると即座に該当利用者のアクティブセッションも強制ロックされ、次回モーダルで名前を選んだ際に新しい 4 桁 PIN を再設定できる。

---

## 6. 確定仕様（意思決定事項）

1. **既存 `KioskBoard` の扱い**: `kiosk` ロールを今回の PIN 付きカレンダー＋利用者切り替え UI へ全面置き換え。
2. **PIN の管理方式（職員共通 PIN）**: **PIN はユーザーには紐づけず**、職員（`staff`）または管理者（`admin`）が `/setting` の **`権限付与` タブ** で共通の 4 桁切り替え PIN を設定・変更する（D1 `app_settings` に PBKDF2-SHA256 保存）。利用者が入力を終えたら職員が 4 桁 PIN で次の利用者へ切り替える運用とする。
3. **対象利用者の選択範囲**: `/setting` で職員・管理者が事前登録した名簿（および履歴）からのみ `userId` で選択可能（未登録名の自動作成なし）。
4. **自動ロック時間**: 無操作 **3 分間** で自動ロック（フロント state 即時クリア＋サーバー側期限検証）。
5. **アプリ内への記載**: 「3 分間無操作で自動ロックされること」および「事前登録された名簿から選択すること」をアプリ画面内に明記する。
