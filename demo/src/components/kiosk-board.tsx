import { useCallback, useEffect, useState } from "react";
import { CalendarDays, CheckCircle2, HeartPulse, Pencil, RotateCcw, Trash2, X } from "lucide-react";
import { deleteKioskHealth, getKioskMembers, saveKioskHealth, type AppUser } from "../lib/demo-store";
import { HealthFormFields, emptyHealthDraft, type HealthDraft } from "./health-fields";

type KioskMember = { id: string; name: string; hasTodayKioskHealth: boolean };
type LastSubmission = { userId: string; memberName: string; draft: HealthDraft };

const COMPLETE_AUTO_RESET_MS = 20_000;
const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
const pad = (n: number) => String(n).padStart(2, "0");
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const formatDate = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return `${y}年${m}月${d}日（${weekdays[new Date(y, m - 1, d).getDay()]}）`;
};

export default function KioskBoard({ initialUser }: { initialUser: AppUser }) {
  const [todayKey, setTodayKey] = useState(() => dateKey(new Date()));
  const [members, setMembers] = useState<KioskMember[]>([]);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [draft, setDraft] = useState<HealthDraft>(emptyHealthDraft);
  const [lastSubmission, setLastSubmission] = useState<LastSubmission | null>(null);
  const [showComplete, setShowComplete] = useState(false);
  const [message, setMessage] = useState("");

  const syncTodayKey = useCallback(() => {
    const current = dateKey(new Date());
    setTodayKey(prev => (prev === current ? prev : current));
    return current;
  }, []);

  const loadMembers = useCallback((dateOverride?: string) => {
    setMembers(getKioskMembers(dateOverride ?? todayKey));
  }, [todayKey]);

  useEffect(() => { loadMembers(); }, [loadMembers]);

  useEffect(() => {
    const handleFocusOrVisible = () => {
      if (document.visibilityState === "hidden") return;
      loadMembers(syncTodayKey());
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
    loadMembers(current);
  }, [syncTodayKey, loadMembers]);

  useEffect(() => {
    if (!showComplete) return;
    const timer = setTimeout(resetForNextPerson, COMPLETE_AUTO_RESET_MS);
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

  function handleSubmit() {
    if (!selectedUserId || draft.healthScore == null) return;
    const currentDate = syncTodayKey();
    const res = saveKioskHealth({ userId: selectedUserId, date: currentDate, ...draft, healthScore: draft.healthScore });
    setLastSubmission({ userId: selectedUserId, memberName: res.memberName, draft: { ...draft } });
    setShowComplete(true);
    loadMembers(currentDate);
  }

  function handleDelete(targetId: string, targetName: string) {
    if (!confirm(`${targetName}さんの本日の体調記録を削除しますか？`)) return;
    const currentDate = syncTodayKey();
    deleteKioskHealth(targetId, currentDate);
    resetForNextPerson();
    setMessage(`${targetName}さんの本日の体調記録を削除しました`);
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
          <div><strong>asobe出席体調管理</strong><small>共通端末・本日の体調チェックイン</small></div>
        </div>
        <div className="header-actions">
          <span className="user-chip">
            <span className="avatar">{initialUser.name.slice(0, 1).toUpperCase()}</span>
            <span className="user-text"><b>{initialUser.name}</b><small>共通アカウント</small></span>
          </span>
        </div>
      </header>
      <main className="main kiosk-main">
        <div className="intro">
          <div>
            <p className="eyebrow">SHARED CHECK-IN · DEMO</p>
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
              <div className="kiosk-complete-icon"><CheckCircle2 size={44} /></div>
              <h2>{lastSubmission.memberName}さんの体調を送信しました</h2>
              <p>本日の記録を保存しました（20秒後に自動で初期画面へ戻ります）。</p>
              <div className="kiosk-complete-actions">
                <button type="button" className="save-button" onClick={resetForNextPerson}><RotateCcw size={17} /> 次の人の入力へ</button>
                <div className="kiosk-complete-sub">
                  <button type="button" className="secondary-button" onClick={handleEditLastSubmission}><Pencil size={15} /> 今の入力を修正する</button>
                  <button type="button" className="modal-delete-btn" onClick={() => handleDelete(lastSubmission.userId, lastSubmission.memberName)}><Trash2 size={15} /> 今の入力を削除する</button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="detail-heading"><div className="heading-icon green"><HeartPulse size={21} /></div><div><span className="section-label">TODAY&apos;S HEALTH</span><h2>{formatDate(todayKey)}</h2></div></div>
              <div className="form-block">
                <label htmlFor="kiosk-member-select">氏名を選択</label>
                <select id="kiosk-member-select" value={selectedUserId} onChange={e => handleSelectMember(e.target.value)}>
                  <option value="">氏名を選択してください</option>
                  {members.map(member => (
                    <option key={member.id} value={member.id}>{member.name}{member.hasTodayKioskHealth ? "（本日入力済み）" : ""}</option>
                  ))}
                </select>
                {selectedMember?.hasTodayKioskHealth && (
                  <p className="kiosk-overwrite-hint">本日はすでに入力済みです。新しく送信すると最新の内容で上書きされます（プライバシー保護のため以前の入力内容は表示されません）。</p>
                )}
              </div>
              <HealthFormFields value={draft} onChange={setDraft} disabled={!selectedUserId} allowClearScore={false} idPrefix="kiosk-health" />
              <div className="form-actions">
                <button type="button" className="save-button" onClick={handleSubmit} disabled={!selectedUserId || draft.healthScore == null}>
                  {selectedMember?.hasTodayKioskHealth ? "本日の体調を上書き保存する" : "今日の体調を送信する"}
                </button>
                {selectedMember?.hasTodayKioskHealth && (
                  <button type="button" className="modal-delete-btn kiosk-delete-btn" onClick={() => handleDelete(selectedMember.id, selectedMember.name)}>
                    <Trash2 size={15} /> {selectedMember.name}さんの本日の入力を削除する
                  </button>
                )}
              </div>
            </>
          )}
        </section>
      </main>
      <footer className="footer">asobe出席体調管理アプリ（デモ版） <span>データはブラウザの localStorage に保存されます。</span></footer>
    </div>
  );
}
