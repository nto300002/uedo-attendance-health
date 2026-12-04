"use client";
import { HeartPulse, Trash2, X } from "lucide-react";
import { HealthFormFields, type HealthDraft } from "../health-fields";

export function SettingHealthEditModal({
  memberName,
  dateLabel,
  hasExistingScore,
  value,
  busy,
  onChange,
  onSave,
  onDelete,
  onClose,
}: {
  memberName: string;
  dateLabel: string;
  hasExistingScore: boolean;
  value: HealthDraft;
  busy: boolean;
  onChange: (next: HealthDraft) => void;
  onSave: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  return (
    <div
      className="health-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="setting-health-edit-title"
      onClick={e => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="health-modal">
        <div className="health-modal-header">
          <div className="health-modal-title">
            <div className="heading-icon green"><HeartPulse size={21} /></div>
            <div>
              <span className="section-label">EDIT MEMBER HEALTH</span>
              <h2 id="setting-health-edit-title">{memberName}さんの体調を編集</h2>
              <p className="health-modal-date">{dateLabel}</p>
            </div>
          </div>
          <button type="button" className="icon-button" onClick={onClose} disabled={busy} aria-label="閉じる">
            <X size={19} />
          </button>
        </div>
        <div className="health-modal-body">
          <HealthFormFields
            value={value}
            onChange={onChange}
            disabled={busy}
            allowClearScore={false}
            idPrefix="setting-edit-health"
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
            {busy ? "保存中…" : "体調を保存する"}
          </button>
        </div>
        {hasExistingScore && (
          <div className="health-modal-delete-row">
            <button type="button" className="modal-delete-btn" onClick={onDelete} disabled={busy}>
              <Trash2 size={15} />
              <span>この日の体調記録を削除する</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
