import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, ClipboardList, HeartPulse, Settings, X } from "lucide-react";
import {
  deleteEntry,
  getData,
  saveEntry,
  saveTodayHealth,
  type AppUser,
  type Attendance,
  type Entry,
  type HealthAlert,
} from "../lib/demo-store";
import ManagerBoard from "./manager-board";
import { HealthFormFields, TodayHealthModal, emptyHealthDraft, type HealthDraft } from "./health-fields";

type Draft = {
  planned: boolean;
  attended: string;
  comment: string;
} & HealthDraft;

const empty: Draft = {
  planned: false,
  attended: "unset",
  ...emptyHealthDraft,
  comment: "",
};

const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
const roleLabel: Record<string, string> = {
  admin: "管理者",
  staff: "職員",
  participant: "利用者",
  kiosk: "共通端末",
};
const pad = (n: number) => String(n).padStart(2, "0");
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const formatDate = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return `${y}年${m}月${d}日（${weekdays[new Date(y, m - 1, d).getDay()]}）`;
};

function entryToHealthDraft(item?: Entry | null): HealthDraft {
  if (!item) return { ...emptyHealthDraft };
  return {
    healthScore: item.health_score ?? null,
    symptomCategory: item.symptom_category || "",
    symptomDetail: item.symptom_detail || "",
    wantsInterview: item.wants_interview === 1,
  };
}

export default function Dashboard({
  initialUser,
  onOpenSetting,
}: {
  initialUser: AppUser;
  onOpenSetting: (date?: string) => void;
}) {
  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => dateKey(today), [today]);
  const todayMonthKey = useMemo(() => `${today.getFullYear()}-${pad(today.getMonth() + 1)}`, [today]);
  const [month, setMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [selected, setSelected] = useState(todayKey);
  const [me, setMe] = useState(initialUser);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [target, setTarget] = useState(
    initialUser.role === "admin" || initialUser.role === "staff" ? "all" : initialUser.id,
  );
  const [entries, setEntries] = useState<Entry[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [healthAlerts, setHealthAlerts] = useState<HealthAlert[]>([]);
  const [todayEntry, setTodayEntry] = useState<Entry | null>(null);
  const [draft, setDraft] = useState<Draft>(empty);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalDraft, setModalDraft] = useState<HealthDraft>(emptyHealthDraft);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 4500);
    return () => clearTimeout(timer);
  }, [message]);

  useEffect(() => {
    setMe(initialUser);
    setTarget(initialUser.role === "admin" || initialUser.role === "staff" ? "all" : initialUser.id);
  }, [initialUser]);

  const manager = me.role === "admin" || me.role === "staff";
  const viewingSelf = target === me.id;
  const monthKey = `${month.getFullYear()}-${pad(month.getMonth() + 1)}`;
  const entry = entries.find(e => e.date === selected);

  const loadData = useCallback(() => {
    const data = getData(monthKey, target);
    setMe(data.me);
    setEntries(data.entries);
    setUsers(data.users || []);
    setAttendance(data.attendance || []);
    setHealthAlerts(data.healthAlerts || []);
    if (monthKey === todayMonthKey && (target === data.me.id || target === "all")) {
      setTodayEntry(data.entries.find(e => e.date === todayKey && e.user_id === data.me.id) ?? null);
    }
  }, [monthKey, target, todayMonthKey, todayKey]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    setDraft(
      entry
        ? {
            planned: !!entry.planned,
            attended: entry.attended,
            ...entryToHealthDraft(entry),
            comment: entry.comment,
          }
        : empty,
    );
  }, [entry, selected]);

  const cells = useMemo(() => {
    const first = month.getDay();
    const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return Array.from({ length: Math.ceil((first + days) / 7) * 7 }, (_, i) => {
      const n = i - first + 1;
      return n > 0 && n <= days ? n : null;
    });
  }, [month]);

  const prevMonth = () => { const m = new Date(month.getFullYear(), month.getMonth() - 1, 1); setMonth(m); setSelected(dateKey(m)); };
  const nextMonth = () => { const m = new Date(month.getFullYear(), month.getMonth() + 1, 1); setMonth(m); setSelected(dateKey(m)); };

  function openTodayModal() {
    const current =
      monthKey === todayMonthKey && (viewingSelf || target === "all")
        ? entries.find(e => e.date === todayKey && e.user_id === me.id) ?? todayEntry
        : todayEntry;
    setModalDraft(entryToHealthDraft(current));
    setModalOpen(true);
  }

  function handleSaveTodayHealth() {
    if (modalDraft.healthScore == null) return;
    saveTodayHealth({ date: todayKey, ...modalDraft, healthScore: modalDraft.healthScore });
    setModalOpen(false);
    loadData();
    setMessage("今日の体調を保存しました（ブラウザのlocalStorageに保存）");
  }

  function handleSave() {
    saveEntry({ date: selected, ...draft });
    loadData();
    setMessage("保存しました");
  }

  function handleRemoveHealth(targetDate: string) {
    if (!confirm(`${formatDate(targetDate)}の体調記録を削除しますか？（通所予定・出席状況は残ります）`)) return;
    deleteEntry(targetDate, "health");
    if (targetDate === todayKey) setTodayEntry(null);
    setModalOpen(false);
    loadData();
    setMessage("体調の記録を削除しました");
  }

  function handleRemove() {
    if (!confirm(`${formatDate(selected)}の記録を削除しますか？`)) return;
    deleteEntry(selected);
    if (selected === todayKey) setTodayEntry(null);
    loadData();
    setMessage("削除しました");
  }

  const targetName = users.find(u => u.id === target)?.name || me.name;
  const plannedCount = entries.filter(e => e.planned).length;
  const todayRecorded = todayEntry?.health_score != null;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark"><CalendarDays size={25} /></div>
          <div><strong>asobe出席体調管理</strong><small>毎日の予定と体調を、ひとつの場所に。</small></div>
        </div>
        <div className="header-actions">
          <span className="user-chip">
            <span className="avatar">{me.name.slice(0, 1).toUpperCase()}</span>
            <span className="user-text">
              <b>{me.name}</b>
              <small>{roleLabel[me.role]}</small>
            </span>
          </span>
          {manager && (
            <button type="button" className="icon-button" onClick={() => onOpenSetting()} aria-label="設定・体調管理">
              <Settings size={21} />
            </button>
          )}
        </div>
      </header>
      <main className="main with-floating-bar">
        <div className="intro">
          <div>
            <p className="eyebrow">ATTENDANCE &amp; WELLNESS · DEMO</p>
            <h1>出席・体調カレンダー</h1>
            <p>日付を選んで、通所予定やその日の様子を記録しましょう。</p>
          </div>
        </div>
        {message && (
          <div className="notice" role="status">
            {message}
            <button onClick={() => setMessage("")} aria-label="閉じる"><X size={16} /></button>
          </div>
        )}
        {manager && target === "all" ? (
          <ManagerBoard
            me={me}
            users={users}
            attendance={attendance}
            healthAlerts={healthAlerts}
            month={month}
            selected={selected}
            busy={false}
            onMonth={setMonth}
            onSelected={setSelected}
            onRefresh={loadData}
            onMessage={setMessage}
            onMyRecord={() => setTarget(me.id)}
            onOpenSetting={onOpenSetting}
          />
        ) : (
          <div className="content-grid">
            <section className="calendar-card">
              <div className="calendar-top">
                <div><span className="section-label">CALENDAR</span><h2>{month.getFullYear()}年 {month.getMonth() + 1}月</h2></div>
                <div className="month-actions">
                  <button onClick={prevMonth} aria-label="前の月"><ChevronLeft size={20} /></button>
                  <button className="today-button" onClick={() => { setMonth(new Date(today.getFullYear(), today.getMonth(), 1)); setSelected(todayKey); }}>今日</button>
                  <button onClick={nextMonth} aria-label="次の月"><ChevronRight size={20} /></button>
                </div>
              </div>
              {manager && (
                <div className="view-user">
                  <label htmlFor="user-select">表示する利用者</label>
                  <select id="user-select" value={target} onChange={e => setTarget(e.target.value)}>
                    <option value="all">全利用者の勤怠</option>
                    <option value={me.id}>自分の予定</option>
                    {users.filter(u => u.id !== me.id).map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                  </select>
                </div>
              )}
              <div className="weekday-row">{weekdays.map((d, i) => <span key={i}>{d}</span>)}</div>
              <div className="calendar-grid">
                {cells.map((day, i) => {
                  if (!day) return <div className="day blank" key={i} />;
                  const key = `${monthKey}-${pad(day)}`;
                  const item = entries.find(e => e.date === key);
                  return (
                    <button key={i} className={`day ${selected === key ? "selected" : ""} ${key === todayKey ? "today" : ""}`} onClick={() => setSelected(key)} aria-label={formatDate(key)} aria-pressed={selected === key}>
                      <span className="day-number">{day}</span>
                      <span className="day-flags">
                        {item?.planned ? <span className="plan-dot" /> : null}
                        {item?.attended === "yes" ? <span className="attend-dot" /> : null}
                        {item?.health_score != null ? <span className="health-dot" /> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="calendar-legend"><span><i className="plan-dot" /> 通所予定</span><span><i className="attend-dot" /> 出席済み</span><span><i className="health-dot" /> 体調記録</span></div>
              <div className="month-summary"><ClipboardList size={19} /><span>{targetName}さんの今月の通所予定</span><strong>{plannedCount}日</strong></div>
            </section>
            <section className="detail-card">
              <div className="detail-heading"><div className="heading-icon green"><HeartPulse size={21} /></div><div><span className="section-label">DAILY RECORD</span><h2>{formatDate(selected)}</h2></div></div>
              {!viewingSelf && <div className="readonly-note">{targetName}さんの記録を閲覧中です。</div>}
              <div className="form-block">
                <label>通所予定</label>
                <div className="segmented two">
                  <button className={draft.planned ? "chosen" : ""} onClick={() => setDraft({ ...draft, planned: true })} disabled={!viewingSelf}>通所する</button>
                  <button className={!draft.planned ? "chosen" : ""} onClick={() => setDraft({ ...draft, planned: false })} disabled={!viewingSelf}>予定なし</button>
                </div>
              </div>
              <div className="form-block">
                <label>出席状況</label>
                <div className="segmented three">
                  {[["unset", "未報告"], ["yes", "出席した"], ["no", "欠席した"]].map(([value, label]) => (
                    <button key={value} className={draft.attended === value ? "chosen" : ""} onClick={() => setDraft({ ...draft, attended: value })} disabled={!viewingSelf}>{label}</button>
                  ))}
                </div>
              </div>
              <HealthFormFields
                value={{ healthScore: draft.healthScore, symptomCategory: draft.symptomCategory, symptomDetail: draft.symptomDetail, wantsInterview: draft.wantsInterview }}
                onChange={next => setDraft(prev => ({ ...prev, ...next }))}
                disabled={!viewingSelf}
                allowClearScore={true}
                idPrefix="panel-health"
              />
              <div className="form-block">
                <label htmlFor="comment">コメント</label>
                <textarea id="comment" value={draft.comment} onChange={e => setDraft({ ...draft, comment: e.target.value })} disabled={!viewingSelf} maxLength={1000} placeholder="連絡事項などを自由に記入できます" rows={3} />
              </div>
              {viewingSelf && (
                <div className="form-actions">
                  <button className="save-button" onClick={handleSave}>この日の内容を保存</button>
                  {entry?.health_score != null && <button type="button" className="delete-button" onClick={() => handleRemoveHealth(selected)}>体調の記録のみ削除</button>}
                  {entry && <button className="delete-button" onClick={handleRemove}>この日の全記録を削除</button>}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
      <div className="floating-health-bar">
        <button type="button" className="floating-health-btn" onClick={openTodayModal}>
          <HeartPulse size={20} />
          <span>{todayRecorded ? "今日の体調を編集（入力済み）" : "今日の体調を入力"}</span>
        </button>
      </div>
      <TodayHealthModal
        open={modalOpen}
        dateLabel={formatDate(todayKey)}
        value={modalDraft}
        busy={false}
        canDelete={todayRecorded}
        onChange={setModalDraft}
        onSave={handleSaveTodayHealth}
        onDelete={() => handleRemoveHealth(todayKey)}
        onClose={() => setModalOpen(false)}
      />
      <footer className="footer">asobe出席体調管理アプリ（デモ版） <span>データはブラウザの localStorage に保存されます。</span></footer>
    </div>
  );
}
