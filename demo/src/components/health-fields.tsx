"use client";
import { useEffect, useState } from "react";
import { HeartPulse, Trash2, X } from "lucide-react";
import { HEALTH_LEVELS, SYMPTOM_OPTIONS, isUnhealthyScore, symptomOptionLabel } from "@/lib/health";

type HealthVisualMode = "emoji" | "image";
const VISUAL_MODE_STORAGE_KEY = "asobe_demo_health_visual_v1";
const VISUAL_MODE_EVENT = "asobe-demo-health-visual-change";

const HEALTH_EMOJI: Record<5 | 4 | 3 | 2 | 1, string> = {
  5: "😄",
  4: "🙂",
  3: "😐",
  2: "😣",
  1: "😫",
};

function readVisualMode(): HealthVisualMode {
  if (typeof window === "undefined") return "emoji";
  return window.localStorage.getItem(VISUAL_MODE_STORAGE_KEY) === "image" ? "image" : "emoji";
}

function writeVisualMode(mode: HealthVisualMode) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(VISUAL_MODE_STORAGE_KEY, mode);
  window.dispatchEvent(new CustomEvent(VISUAL_MODE_EVENT, { detail: mode }));
}

export type HealthDraft = {
  healthScore: number | null;
  symptomCategory: string;
  symptomDetail: string;
  wantsInterview: boolean;
};

export const emptyHealthDraft: HealthDraft = {
  healthScore: null,
  symptomCategory: "",
  symptomDetail: "",
  wantsInterview: false,
};

export function HealthFormFields({
  value,
  onChange,
  disabled = false,
  allowClearScore = false,
  idPrefix = "health",
  hiraganaMode = false,
}: {
  value: HealthDraft;
  onChange: (next: HealthDraft) => void;
  disabled?: boolean;
  allowClearScore?: boolean;
  idPrefix?: string;
  hiraganaMode?: boolean;
}) {
  const showSymptomDropdown = isUnhealthyScore(value.healthScore);
  const [visualMode, setVisualMode] = useState<HealthVisualMode>(readVisualMode);

  useEffect(() => {
    const sync = () => setVisualMode(readVisualMode());
    window.addEventListener(VISUAL_MODE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(VISUAL_MODE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  function switchVisualMode(next: HealthVisualMode) {
    setVisualMode(next);
    writeVisualMode(next);
  }

  return (
    <>
      <div className="form-block">
        <div className="health-score-header-row">
          <label>{hiraganaMode ? "たいちょう（5だんかい・よいじゅん）" : "体調（5段階・良い順）"}</label>
          <div className="health-visual-toggle" role="group" aria-label="アイコン表示切替">
            <button
              type="button"
              className={`health-visual-btn ${visualMode === "emoji" ? "active" : ""}`}
              aria-pressed={visualMode === "emoji"}
              onClick={() => switchVisualMode("emoji")}
            >
              😄 {hiraganaMode ? "えもじver" : "絵文字ver"}
            </button>
            <button
              type="button"
              className={`health-visual-btn ${visualMode === "image" ? "active" : ""}`}
              aria-pressed={visualMode === "image"}
              onClick={() => switchVisualMode("image")}
            >
              🎨 {hiraganaMode ? "AIがぞうver" : "AI画像ver"}
            </button>
          </div>
        </div>
        <div className={`health-score-grid visual-${visualMode}`} role="group" aria-label={hiraganaMode ? "たいちょう（5だんかい）" : "体調（5段階）"}>
          {HEALTH_LEVELS.map(level => {
            const chosen = value.healthScore === level.score;
            return (
              <button
                key={level.score}
                type="button"
                className={`health-score-btn ${chosen ? "chosen" : ""} ${level.unhealthy ? "unhealthy" : "good"}`}
                aria-pressed={chosen}
                disabled={disabled}
                onClick={() => {
                  const nextScore = allowClearScore && chosen ? null : level.score;
                  onChange({
                    ...value,
                    healthScore: nextScore,
                    symptomCategory: isUnhealthyScore(nextScore) ? value.symptomCategory : "",
                  });
                }}
              >
                {visualMode === "emoji" ? (
                  <span className="health-score-emoji" aria-hidden="true">{HEALTH_EMOJI[level.score]}</span>
                ) : (
                  <img
                    className="health-score-img"
                    src={`/health-icons/health-${level.score}.jpg?v=2`}
                    alt=""
                    aria-hidden="true"
                  />
                )}
                <strong>{level.score}</strong>
                <span>{hiraganaMode ? level.hiraganaLabel : level.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {showSymptomDropdown && (
        <div className="form-block">
          <label htmlFor={`${idPrefix}-symptom`}>
            {hiraganaMode ? "ふちょうのげんいん・しょうじょう（にんい）" : "不調の原因・症状（任意）"}
          </label>
          <select
            id={`${idPrefix}-symptom`}
            value={value.symptomCategory}
            onChange={e => onChange({ ...value, symptomCategory: e.target.value })}
            disabled={disabled}
          >
            <option value="">{hiraganaMode ? "（えらばない）" : "（選択なし）"}</option>
            {SYMPTOM_OPTIONS.map(option => (
              <option key={option} value={option}>
                {symptomOptionLabel(option, hiraganaMode)}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="form-block">
        <label htmlFor={`${idPrefix}-symptom-detail`}>
          {showSymptomDropdown
            ? hiraganaMode
              ? "ふちょうのしょうさい・メモ（にんい）"
              : "不調の詳細・備考（任意）"
            : hiraganaMode
              ? "メモ（じゆうきにゅう・にんい）"
              : "備考（自由記述・任意）"}
        </label>
        <textarea
          id={`${idPrefix}-symptom-detail`}
          value={value.symptomDetail}
          onChange={e => onChange({ ...value, symptomDetail: e.target.value })}
          disabled={disabled}
          maxLength={500}
          rows={3}
          placeholder={
            showSymptomDropdown
              ? hiraganaMode
                ? "ぐたいてきなしょうじょうやげんいん（てんこう、すいみん、ストレスなど）があればかけます"
                : "具体的な症状や原因（天候、睡眠、ストレスなど）があれば記入できます"
              : hiraganaMode
                ? "たいちょうメモやつたえておきたいことがあればじゆうにかけます"
                : "体調メモや伝えておきたいことがあれば自由に記入できます"
          }
        />
      </div>

      <div className="form-block">
        <label className={`interview-check ${value.wantsInterview ? "checked" : ""}`}>
          <input
            type="checkbox"
            checked={value.wantsInterview}
            onChange={e => onChange({ ...value, wantsInterview: e.target.checked })}
            disabled={disabled}
          />
          <span>
            <b>{hiraganaMode ? "しょくいんとのめんだんをきぼうする" : "職員との面談を希望する"}</b>
            <small>
              {hiraganaMode
                ? "そうだんしたいことがあるばあいはチェックしてください"
                : "相談したいことがある場合はチェックしてください"}
            </small>
          </span>
        </label>
      </div>
    </>
  );
}

export function TodayHealthModal({
  open,
  dateLabel,
  value,
  busy,
  canDelete = false,
  onChange,
  onSave,
  onDelete,
  onClose,
}: {
  open: boolean;
  dateLabel: string;
  value: HealthDraft;
  busy: boolean;
  canDelete?: boolean;
  onChange: (next: HealthDraft) => void;
  onSave: () => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onClose]);

  if (!open) return null;

  return (
    <div
      className="health-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="today-health-modal-title"
      onClick={e => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="health-modal">
        <div className="health-modal-header">
          <div className="health-modal-title">
            <div className="heading-icon green">
              <HeartPulse size={21} />
            </div>
            <div>
              <span className="section-label">TODAY&apos;S HEALTH CHECK-IN</span>
              <h2 id="today-health-modal-title">今日の体調を入力</h2>
              <p className="health-modal-date">{dateLabel}</p>
            </div>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            disabled={busy}
            aria-label="閉じる"
          >
            <X size={19} />
          </button>
        </div>

        <div className="health-modal-body">
          <HealthFormFields
            value={value}
            onChange={onChange}
            disabled={busy}
            allowClearScore={false}
            idPrefix="modal-health"
          />
        </div>

        <div className="health-modal-actions">
          <button type="button" className="secondary-button" onClick={onClose} disabled={busy}>
            キャンセル
          </button>
          <button
            type="button"
            className="save-button"
            onClick={onSave}
            disabled={busy || value.healthScore == null}
          >
            {busy ? "保存中…" : "今日の体調を保存"}
          </button>
        </div>
        {canDelete && onDelete && (
          <div className="health-modal-delete-row">
            <button type="button" className="modal-delete-btn" onClick={onDelete} disabled={busy}>
              <Trash2 size={15} />
              <span>今日の体調を削除する</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
