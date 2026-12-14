# テスト要件リスト（境界値・代表値）：kiosk-health-checkin

> 🔒 厳密仕様: [specs/kiosk-health-checkin.spec.json](../../specs/kiosk-health-checkin.spec.json)

## 境界値・同値分割テーブル

| 観点 | 入力 / 条件 | 種別 | 期待結果 |
| --- | --- | --- | --- |
| `healthScore` | `1`（下限・不調） | 境界値 | 200 OK、原因チップ保存対象 |
| `healthScore` | `3`（不調の上限） | 境界値 | 200 OK、原因チップ表示＆保存対象 |
| `healthScore` | `4`（良好の下限） | 境界値 | 200 OK、`symptom_category` は `""` に正規化 |
| `healthScore` | `5`（上限・良好） | 境界値 | 200 OK、`symptom_category` は `""` に正規化 |
| `healthScore` | `0` / `6` / `null` | 異常系 | 400 `INVALID_HEALTH_FIELDS` |
| `symptomCategory` | `""`（未選択） | 境界値 | 200 OK |
| `symptomCategory` | `"寝不足"`（単一チップ） | 代表値 | 200 OK |
| `symptomCategory` | `"寝不足、頭痛、その他"`（複数チップ） | 代表値 | 200 OK、重複除去して保存 |
| `symptomCategory` | `"寝不足、不正な症状"` | 異常系 | 400 `INVALID_HEALTH_FIELDS` |
| `symptomDetail` | 0文字 / 500文字 | 境界値 | 200 OK |
| `symptomDetail` | 501文字 | 異常系 | 400 `INVALID_HEALTH_FIELDS` |
| `date` | JST 当日 / 当日±1日 | 境界値 | 200 OK |
| `date` | JST 当日±2日 / 不正形式 | 異常系 | 400 `INVALID_REQUEST` |
| 権限 | `role = kiosk` | 正常系 | 200 OK |
| 権限 | 未ログイン / `role != kiosk` | 異常系 | 401 / 403 |
