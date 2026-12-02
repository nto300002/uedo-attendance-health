"use client";
import { useEffect, useMemo, useState } from "react";
import { KeyRound, ShieldAlert, UserCheck, X } from "lucide-react";
import type { AppUser } from "./server";

export type KioskMemberOption = {
  id: string;
  name: string;
};

type HistoryItem = {
  userId: string;
  name: string;
};

const HISTORY_STORAGE_KEY = "uedo_kiosk_member_history_v1";
const MAX_HISTORY = 10;

function readHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is HistoryItem =>
        Boolean(item) && typeof item.userId === "string" && typeof item.name === "string",
    );
  } catch {
    return [];
  }
}

function saveHistory(userId: string, name: string): void {
  try {
    const current = readHistory().filter(item => item.userId !== userId);
    const next = [{ userId, name }, ...current].slice(0, MAX_HISTORY);
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export default function KioskSwitcherModal({
  open,
  pinConfigured,
  members,
  currentMemberId,
  onUnlocked,
  onClose,
}: {
  open: boolean;
  pinConfigured: boolean;
  members: KioskMemberOption[];
  currentMemberId: string | null;
  onUnlocked: (member: AppUser) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [selectedUserId, setSelectedUserId] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setSelectedUserId("");
    setPin("");
    setError("");
    const validIds = new Set(members.map(m => m.id));
    setHistory(readHistory().filter(item => validIds.has(item.userId)));
  }, [open, members]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onClose]);

  const filteredMembers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return members;
    return members.filter(m => m.name.toLowerCase().includes(q));
  }, [members, query]);

  const selectedMember = useMemo(
    () => members.find(m => m.id === selectedUserId) ?? null,
    [members, selectedUserId],
  );

  if (!open) return null;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!pinConfigured) {
      setError("切り替え用PINが未設定です。職員・管理者が /setting の「PIN設定・利用者編集」タブで設定してください。");
      return;
    }
    if (!selectedMember) {
      setError("次の利用者を選択してください");
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      setError("職員用の4桁PINを入力してください");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/kiosk/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: selectedMember.id,
          pin,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; activeMember?: AppUser; error?: string };
      if (!res.ok || !data.activeMember) {
        throw new Error(data.error || "認証に失敗しました");
      }
      saveHistory(data.activeMember.id, data.activeMember.name);
      onUnlocked(data.activeMember);
    } catch (e) {
      setError((e as Error).message);
      setPin("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="health-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="kiosk-switcher-title"
      onClick={e => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="health-modal">
        <div className="health-modal-header">
          <div className="health-modal-title">
            <div className="heading-icon green">
              <UserCheck size={21} />
            </div>
            <div>
              <span className="section-label">STAFF MEMBER SWITCHER</span>
              <h2 id="kiosk-switcher-title">利用者を切り替え（職員操作）</h2>
              <p className="health-modal-date">職員が次の利用者を選び、4桁PINで切り替えます</p>
            </div>
          </div>
          <button type="button" className="icon-button" onClick={onClose} disabled={busy} aria-label="閉じる">
            <X size={19} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="kiosk-policy-note" role="note">
            <ShieldAlert size={16} />
            <div>
              <p>事前に登録された氏名から選択してください（一覧にない場合は /setting から追加してください）。</p>
              <p>セキュリティ保護のため、<strong>3分間操作がない場合は自動的にロック</strong>されます。</p>
            </div>
          </div>

          {!pinConfigured && (
            <div className="kiosk-error-box" role="alert">
              切り替え用の4桁PINがまだ設定されていません。職員・管理者が /setting の「PIN設定・利用者編集」タブで設定してください。
            </div>
          )}

          {history.length > 0 && (
            <div className="form-block">
              <label>履歴から選択</label>
              <div className="kiosk-history-chips">
                {history.map(item => (
                  <button
                    key={item.userId}
                    type="button"
                    className={`kiosk-history-chip ${selectedUserId === item.userId ? "active" : ""}`}
                    onClick={() => {
                      setSelectedUserId(item.userId);
                      setError("");
                    }}
                    disabled={busy || !pinConfigured}
                  >
                    {item.name}
                    {currentMemberId === item.userId ? "（現在）" : ""}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="form-block">
            <label htmlFor="kiosk-name-filter">次の利用者を検索・選択</label>
            <input
              id="kiosk-name-filter"
              className="text-input kiosk-filter-input"
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="氏名で絞り込み（例：山田）"
              disabled={busy || !pinConfigured}
            />
            <select
              id="kiosk-member-dropdown"
              aria-label="事前登録された氏名"
              value={selectedUserId}
              onChange={e => {
                setSelectedUserId(e.target.value);
                setError("");
              }}
              disabled={busy || !pinConfigured}
            >
              <option value="">事前登録された氏名から選択してください</option>
              {filteredMembers.map(member => (
                <option key={member.id} value={member.id}>
                  {member.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-block pin-block">
            <label htmlFor="kiosk-pin-input">
              <KeyRound size={15} className="inline-icon" /> 職員用 4桁PIN を入力
            </label>
            <input
              id="kiosk-pin-input"
              className="text-input pin-input"
              type="password"
              inputMode="numeric"
              pattern="\d{4}"
              maxLength={4}
              autoComplete="off"
              placeholder="4桁の数字"
              value={pin}
              onChange={e => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
              disabled={busy || !pinConfigured}
            />
          </div>

          {error && (
            <div className="kiosk-error-box" role="alert">
              {error}
            </div>
          )}

          <div className="health-modal-actions">
            <button type="button" className="secondary-button" onClick={onClose} disabled={busy}>
              キャンセル
            </button>
            <button
              type="submit"
              className="save-button"
              disabled={busy || !pinConfigured || !selectedMember || pin.length !== 4}
            >
              {busy ? "確認中…" : "この利用者に切り替える"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
