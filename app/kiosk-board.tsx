"use client";
import { useCallback, useEffect, useState } from "react";
import { CalendarDays, CheckCircle2, HeartPulse, LogOut, Pencil, RotateCcw, Trash2, X } from "lucide-react";
import type { AppUser } from "./server";
import { HealthFormFields, emptyHealthDraft, type HealthDraft } from "./health-fields";

type KioskMember = {
  id: string;
  name: string;
  hasTodayKioskHealth: boolean;
};

type LastSubmission = {
  userId: string;
  memberName: string;
  draft: HealthDraft;
};

const COMPLETE_AUTO_RESET_MS = 20_000;
const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
const pad = (n: number) => String(n).padStart(2, "0");
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const formatDate = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return `${y}年${m}月${d}日（${weekdays[new Date(y, m - 1, d).getDay()]}）`;
};

export default function KioskBoard({ initialUser, signOutPath }: { initialUser: AppUser; signOutPath: string }) {
  const [todayKey, setTodayKey] = useState(() => dateKey(new Date()));
  const [members, setMembers] = useState<KioskMember[]>([]);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [draft, setDraft] = useState<HealthDraft>(emptyHealthDraft);
  const [lastSubmission, setLastSubmission] = useState<LastSubmission | null>(null);
  const [showComplete, setShowComplete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const syncTodayKey = useCallback(() => {
    const current = dateKey(new Date());
    setTodayKey(prev => (prev === current ? prev : current));
    return current;
  }, []);

  const loadMembers = useCallback(async (dateOverride?: string) => {
    const targetDate = dateOverride ?? todayKey;
    const res = await fetch(`/api/kiosk/members?date=${targetDate}`, { cache: "no-store" });
    const data = (await res.json()) as { members?: KioskMember[]; error?: string };
    if (!res.ok) throw new Error(data.error || "利用者一覧の読み込みに失敗しました");
    setMembers(data.members || []);
  }, [todayKey]);

  useEffect(() => {
    loadMembers().catch(e => setMessage((e as Error).message));
  }, [loadMembers]);

  // タブ開きっぱなしで日付をまたいだ場合に自動で当日日付へ同期
  useEffect(() => {
    const handleFocusOrVisible = () => {
      if (document.visibilityState === "hidden") return;
      const current = syncTodayKey();
      loadMembers(current).catch(() => {});
    };
    window.addEventListener("focus", handleFocusOrVisible);
    document.addEventListener("visibilitychange", handleFocusOrVisible);
    return () => {
      window.removeEventListener("focus", handleFocusOrVisible);
      document.removeEventListener("visibilitychange", handleFocusOrVisible);
    };
  }, [syncTodayKey, loadMembers]);

  const resetForNextPerson = useCallback(() => {
    const current = syncTodayKey();
    setSelectedUserId("");
    setDraft({ ...emptyHealthDraft });
    setLastSubmission(null);
    setShowComplete(false);
    setMessage("");
    loadMembers(current).catch(() => {});
  }, [syncTodayKey, loadMembers]);

  // 送信完了画面を放置した場合の覗き見防止（20秒後に自動リセット）
  useEffect(() => {
    if (!showComplete) return;
    const timer = setTimeout(() => {
      resetForNextPerson();
    }, COMPLETE_AUTO_RESET_MS);
    return () => clearTimeout(timer);
  }, [showComplete, resetForNextPerson]);

  const selectedMember = members.find(m => m.id === selectedUserId) ?? null;

  function handleSelectMember(nextUserId: string) {
    syncTodayKey();
    setSelectedUserId(nextUserId);
    setDraft({ ...emptyHealthDraft });
    setLastSubmission(null);
    setShowComplete(false);
    setMessage("");
  }

  async function handleSubmit() {
    if (!selectedUserId || draft.healthScore == null) return;
    const currentDate = syncTodayKey();
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/kiosk/health", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: selectedUserId,
          date: currentDate,
          ...draft,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; memberName?: string; error?: string };
      if (!res.ok) throw new Error(data.error || "送信に失敗しました");
      const memberName = data.memberName || selectedMember?.name || "";
      setLastSubmission({ userId: selectedUserId, memberName, draft: { ...draft } });
      setShowComplete(true);
      await loadMembers(currentDate);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(targetId: string, targetName: string) {
    if (!confirm(`${targetName}さんの本日の体調記録を削除しますか？`)) return;
    const currentDate = syncTodayKey();
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch(
        `/api/kiosk/health?userId=${encodeURIComponent(targetId)}&date=${currentDate}`,
        { method: "DELETE" },
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "削除に失敗しました");
      await loadMembers(currentDate);
      resetForNextPerson();
      setMessage(`${targetName}さんの本日の体調記録を削除しました`);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function handleEditLastSubmission() {
    if (!lastSubmission) return;
    setSelectedUserId(lastSubmission.userId);
    setDraft({ ...lastSubmission.draft });
    setShowComplete(false);
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark"><CalendarDays size={25} /></div>
          <div>
            <strong>asobe出席体調管理</strong>
            <small>共通端末・本日の体調チェックイン</small>
          </div>
        </div>
        <div className="header-actions">
          <span className="user-chip">
            <span className="avatar">{initialUser.name.slice(0, 1).toUpperCase()}</span>
            <span className="user-text">
              <b>{initialUser.name}</b>
              <small>共通アカウント</small>
            </span>
          </span>
          <a className="icon-button" href={signOutPath} target="_top" aria-label="ログアウト">
            <LogOut size={20} />
          </a>
        </div>
      </header>

      <main className="main kiosk-main">
        <div className="intro">
          <div>
            <p className="eyebrow">SHARED CHECK-IN</p>
            <h1>本日の体調を入力</h1>
            <p>{formatDate(todayKey)} — 氏名を選んで体調を送信してください（他の人の内容やカレンダーは表示されません）。</p>
          </div>
        </div>

        {message && (
          <div className="notice" role="status">
            {message}
            <button onClick={() => setMessage("")} aria-label="閉じる"><X size={16} /></button>
          </div>
        )}

        <section className="detail-card kiosk-card">
          {showComplete && lastSubmission ? (
            <div className="kiosk-complete">
              <div className="kiosk-complete-icon">
                <CheckCircle2 size={44} />
              </div>
              <h2>{lastSubmission.memberName}さんの体調を送信しました</h2>
              <p>本日の記録を保存しました（20秒後に自動で初期画面へ戻ります）。</p>
              <div className="kiosk-complete-actions">
                <button type="button" className="save-button" onClick={resetForNextPerson} disabled={busy}>
                  <RotateCcw size={17} /> 次の人の入力へ
                </button>
                <div className="kiosk-complete-sub">
                  <button type="button" className="secondary-button" onClick={handleEditLastSubmission} disabled={busy}>
                    <Pencil size={15} /> 今の入力を修正する
                  </button>
                  <button
                    type="button"
                    className="modal-delete-btn"
                    onClick={() => handleDelete(lastSubmission.userId, lastSubmission.memberName)}
                    disabled={busy}
                  >
                    <Trash2 size={15} /> 今の入力を削除する
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="detail-heading">
                <div className="heading-icon green"><HeartPulse size={21} /></div>
                <div>
                  <span className="section-label">TODAY&apos;S HEALTH</span>
                  <h2>{formatDate(todayKey)}</h2>
                </div>
              </div>

              <div className="form-block">
                <label htmlFor="kiosk-member-select">氏名を選択</label>
                <select
                  id="kiosk-member-select"
                  value={selectedUserId}
                  onChange={e => handleSelectMember(e.target.value)}
                  disabled={busy}
                >
                  <option value="">氏名を選択してください</option>
                  {members.map(member => (
                    <option key={member.id} value={member.id}>
                      {member.name}{member.hasTodayKioskHealth ? "（本日入力済み）" : ""}
                    </option>
                  ))}
                </select>
                {members.length === 0 && (
                  <p className="kiosk-empty-hint">利用者がまだ登録されていません。職員・管理者が /setting から利用者を登録してください。</p>
                )}
                {selectedMember?.hasTodayKioskHealth && (
                  <p className="kiosk-overwrite-hint">
                    本日はすでに入力済みです。新しく送信すると最新の内容で上書きされます（プライバシー保護のため以前の入力内容は表示されません）。
                  </p>
                )}
              </div>

              <HealthFormFields
                value={draft}
                onChange={setDraft}
                disabled={busy || !selectedUserId}
                allowClearScore={false}
                idPrefix="kiosk-health"
              />

              <div className="form-actions">
                <button
                  type="button"
                  className="save-button"
                  onClick={handleSubmit}
                  disabled={busy || !selectedUserId || draft.healthScore == null}
                >
                  {busy
                    ? "送信中…"
                    : selectedMember?.hasTodayKioskHealth
                      ? "本日の体調を上書き保存する"
                      : "今日の体調を送信する"}
                </button>
                {selectedMember?.hasTodayKioskHealth && (
                  <button
                    type="button"
                    className="modal-delete-btn kiosk-delete-btn"
                    onClick={() => handleDelete(selectedMember.id, selectedMember.name)}
                    disabled={busy}
                  >
                    <Trash2 size={15} /> {selectedMember.name}さんの本日の入力を削除する
                  </button>
                )}
              </div>
            </>
          )}
        </section>
      </main>
      <footer className="footer">asobe出席体調管理アプリ <span>毎日の記録を大切に。</span></footer>
    </div>
  );
}
