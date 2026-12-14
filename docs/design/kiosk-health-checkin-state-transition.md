# 状態遷移表：kiosk-health-checkin

> 🔒 厳密仕様: [specs/kiosk-health-checkin.spec.json](../../specs/kiosk-health-checkin.spec.json)

## 概要
共通端末（`kiosk` ロール）の1画面完結チェックイン画面における、利用者選択〜体調選択〜不調原因複数選択〜送信・自動リセットまでの状態遷移を定義する。

## 状態遷移図

```mermaid
stateDiagram-v2
    [*] --> IDLE
    IDLE --> MEMBER_SELECTED : selectMember
    MEMBER_SELECTED --> SCORE_HEALTHY : selectHealthyScore (4..5)
    MEMBER_SELECTED --> SCORE_UNHEALTHY : selectUnhealthyScore (1..3)
    SCORE_UNHEALTHY --> SCORE_UNHEALTHY : toggleSymptomChip
    SCORE_UNHEALTHY --> SCORE_HEALTHY : selectHealthyScore (4..5)
    SCORE_HEALTHY --> SCORE_UNHEALTHY : selectUnhealthyScore (1..3)
    SCORE_HEALTHY --> SUBMITTING : submit
    SCORE_UNHEALTHY --> SUBMITTING : submit
    SUBMITTING --> IDLE : submitSuccess (自動リセット + トースト)
    SUBMITTING --> SCORE_UNHEALTHY : submitError (入力保持 + エラー表示)
```
