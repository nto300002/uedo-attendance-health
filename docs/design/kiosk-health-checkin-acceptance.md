# 受け入れ要件：kiosk-health-checkin

> 🔒 厳密仕様: [specs/kiosk-health-checkin.spec.json](../../specs/kiosk-health-checkin.spec.json)

## 受け入れ基準チェックリスト
- [x] `specs/kiosk-health-checkin.spec.json` が `validate-spec.mjs` を通過し、`status: "locked"` で確定していること
- [x] 共通端末画面で「名前を選ぶ」〜「送信して次の人へ」まで 1 画面で操作でき、送信後に自動リセットされること
- [x] 体調 3 以下で複数選択した原因チップ（`"、"` 区切り）および詳細メモが `POST /api/kiosk/health` で HTTP 200 保存され、D1 の `entries.symptom_category` / `symptom_detail` に正確に記録されること
- [x] 未許可の原因トークン・501文字以上のメモ・不正日付・非 `kiosk` ロールからの送信が適切に拒否（400/401/403）されること
- [x] `npx tsc --noEmit` および `npm run build` がエラーなく完了すること
