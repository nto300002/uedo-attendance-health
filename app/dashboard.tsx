"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, ClipboardList, HeartPulse, LogOut, Settings2, Users, X } from "lucide-react";
import type { AppUser, Entry, Attendance, HealthAlert } from "./server";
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
const roleLabel: Record<string, string> = { admin: "管理者", staff: "職員", participant: "利用者" };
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

export default function Dashboard({ initialUser, signOutPath }: { initialUser: AppUser; signOutPath: string }) {
  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => dateKey(today), [today]);
  const todayMonthKey = useMemo(() => `${today.getFullYear()}-${pad(today.getMonth() + 1)}`, [today]);
  const [month, setMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [selected, setSelected] = useState(todayKey);
  const [me, setMe] = useState(initialUser);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [target, setTarget] = useState(initialUser.role === "admin" || initialUser.role === "staff" ? "all" : initialUser.id);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [healthAlerts, setHealthAlerts] = useState<HealthAlert[]>([]);
  const [todayEntry, setTodayEntry] = useState<Entry | null>(null);
  const [draft, setDraft] = useState<Draft>(empty);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalDraft, setModalDraft] = useState<HealthDraft>(emptyHealthDraft);
  const [settings, setSettings] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const manager = me.role === "admin" || me.role === "staff";
  const viewingSelf = target === me.id;
  const monthKey = `${month.getFullYear()}-${pad(month.getMonth() + 1)}`;
  const entry = entries.find(e => e.date === selected);

  const loadData = useCallback(async () => {
    const res = await fetch(`/api/data?month=${monthKey}&user=${encodeURIComponent(target)}`, { cache: "no-store" });
    const data = (await res.json()) as {
      me: AppUser;
      entries: Entry[];
      users?: AppUser[] | null;
      attendance?: Attendance[];
      healthAlerts?: HealthAlert[];
      error?: string;
    };
    if (!res.ok) throw new Error(data.error || "読み込みに失敗しました");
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
    loadData().catch(e => setMessage((e as Error).message));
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

  const prevMonth = () => {
    const m = new Date(month.getFullYear(), month.getMonth() - 1, 1);
    setMonth(m);
    setSelected(dateKey(m));
  };
  const nextMonth = () => {
    const m = new Date(month.getFullYear(), month.getMonth() + 1, 1);
    setMonth(m);
    setSelected(dateKey(m));
  };

  function openTodayModal() {
    const current =
      monthKey === todayMonthKey && (viewingSelf || target === "all")
        ? entries.find(e => e.date === todayKey && e.user_id === me.id) ?? todayEntry
        : todayEntry;
    setModalDraft(entryToHealthDraft(current));
    setModalOpen(true);
  }

  async function saveTodayHealth() {
    if (modalDraft.healthScore == null) return;
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/entries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: todayKey, ...modalDraft }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "保存に失敗しました");
      setTodayEntry(prev => ({
        user_id: me.id,
        date: todayKey,
        planned: prev?.planned ?? 0,
        attended: prev?.attended ?? "unset",
        health: prev?.health ?? "",
        health_score: modalDraft.healthScore,
        symptom_category: modalDraft.symptomCategory,
        symptom_detail: modalDraft.symptomDetail,
        wants_interview: modalDraft.wantsInterview ? 1 : 0,
        comment: prev?.comment ?? "",
        updated_at: new Date().toISOString(),
      }));
      setModalOpen(false);
      await loadData();
      setMessage("今日の体調を保存しました");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/entries", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: selected, ...draft }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "保存に失敗しました");
      await loadData();
      setMessage("保存しました");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function removeHealth(targetDate: string) {
    if (!confirm(`${formatDate(targetDate)}の体調記録を削除しますか？（通所予定・出席状況は残ります）`)) return;
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch(`/api/entries?date=${targetDate}&scope=health`, { method: "DELETE" });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "削除に失敗しました");
      if (targetDate === todayKey) setTodayEntry(null);
      setModalOpen(false);
      await loadData();
      setMessage("体調の記録を削除しました");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm(`${formatDate(selected)}の記録を削除しますか？`)) return;
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch(`/api/entries?date=${selected}`, { method: "DELETE" });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "削除に失敗しました");
      if (selected === todayKey) setTodayEntry(null);
      await loadData();
      setMessage("削除しました");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function updateUser(user: AppUser, name: string, role: string) {
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: user.id, name, ...(me.role === "admin" ? { role } : {}) }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "更新に失敗しました");
      await loadData();
      setMessage("利用者情報を更新しました");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteUser(user: AppUser) {
    if (!confirm(`${user.name}さんと全記録を削除しますか？`)) return;
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch(`/api/users?id=${encodeURIComponent(user.id)}`, { method: "DELETE" });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "削除に失敗しました");
      if (target === user.id) setTarget(me.id);
      await loadData();
      setMessage("利用者を削除しました");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const targetName = users.find(u => u.id === target)?.name || me.name;
  const plannedCount = entries.filter(e => e.planned).length;
  const showFloatingHealthButton = !settings;
  const todayRecorded = todayEntry?.health_score != null;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark"><CalendarDays size={25} /></div>
          <div><strong>上土出席体調管理</strong><small>毎日の予定と体調を、ひとつの場所に。</small></div>
        </div>
        <div className="header-actions">
          <span className="user-chip">
            <span className="avatar">{me.name.slice(0, 1).toUpperCase()}</span>
            <span className="user-text"><b>{me.name}</b><small>{roleLabel[me.role]}</small></span>
          </span>
          {manager && (
            <button className={settings ? "icon-button active" : "icon-button"} onClick={() => setSettings(!settings)} aria-label="設定">
              <Settings2 size={21} />
            </button>
          )}
          <a className="icon-button" href={signOutPath} target="_top" aria-label="ログアウト">
            <LogOut size={20} />
          </a>
        </div>
      </header>
      <main className={`main ${showFloatingHealthButton ? "with-floating-bar" : ""}`}>
        <div className="intro">
          <div>
            <p className="eyebrow">ATTENDANCE &amp; WELLNESS</p>
            <h1>{settings ? "利用者設定" : "出席・体調カレンダー"}</h1>
            <p>{settings ? "利用者の名前と権限を管理できます。" : "日付を選んで、通所予定やその日の様子を記録しましょう。"}</p>
          </div>
          {settings && (
            <button className="secondary-button" onClick={() => setSettings(false)}>
              <X size={17} /> カレンダーに戻る
            </button>
          )}
        </div>
        {message && (
          <div className="notice" role="status">
            {message}
            <button onClick={() => setMessage("")} aria-label="閉じる"><X size={16} /></button>
          </div>
        )}
        {settings && manager ? (
          <section className="settings-card">
            <div className="card-heading">
              <div className="heading-icon purple"><Users size={21} /></div>
              <div><h2>ユーザー一覧</h2><p>名前を編集し、必要に応じて権限を変更できます。</p></div>
              <span className="count-pill">{users.length} 名</span>
            </div>
            <div className="users-list">
              {users.map(user => (
                <UserRow key={user.id} user={user} me={me} busy={busy} onSave={updateUser} onDelete={deleteUser} />
              ))}
            </div>
          </section>
        ) : manager && target === "all" ? (
          <ManagerBoard
            me={me}
            users={users}
            attendance={attendance}
            healthAlerts={healthAlerts}
            month={month}
            selected={selected}
            busy={busy}
            onMonth={setMonth}
            onSelected={setSelected}
            onRefresh={loadData}
            onMessage={setMessage}
            onMyRecord={() => setTarget(me.id)}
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
                    {users.filter(u => u.id !== me.id).map(u => (
                      <option key={u.id} value={u.id}>{u.name}</option>
                    ))}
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
                    <button
                      key={i}
                      className={`day ${selected === key ? "selected" : ""} ${key === todayKey ? "today" : ""}`}
                      onClick={() => setSelected(key)}
                      aria-label={formatDate(key)}
                      aria-pressed={selected === key}
                    >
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
              <div className="calendar-legend">
                <span><i className="plan-dot" /> 通所予定</span>
                <span><i className="attend-dot" /> 出席済み</span>
                <span><i className="health-dot" /> 体調記録</span>
              </div>
              <div className="month-summary">
                <ClipboardList size={19} />
                <span>{targetName}さんの今月の通所予定</span>
                <strong>{plannedCount}日</strong>
              </div>
            </section>
            <section className="detail-card">
              <div className="detail-heading">
                <div className="heading-icon green"><HeartPulse size={21} /></div>
                <div><span className="section-label">DAILY RECORD</span><h2>{formatDate(selected)}</h2></div>
              </div>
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
                    <button key={value} className={draft.attended === value ? "chosen" : ""} onClick={() => setDraft({ ...draft, attended: value })} disabled={!viewingSelf}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <HealthFormFields
                value={{
                  healthScore: draft.healthScore,
                  symptomCategory: draft.symptomCategory,
                  symptomDetail: draft.symptomDetail,
                  wantsInterview: draft.wantsInterview,
                }}
                onChange={next => setDraft(prev => ({ ...prev, ...next }))}
                disabled={!viewingSelf}
                allowClearScore={true}
                idPrefix="panel-health"
              />
              <div className="form-block">
                <label htmlFor="comment">コメント</label>
                <textarea
                  id="comment"
                  value={draft.comment}
                  onChange={e => setDraft({ ...draft, comment: e.target.value })}
                  disabled={!viewingSelf}
                  maxLength={1000}
                  placeholder="連絡事項などを自由に記入できます"
                  rows={3}
                />
              </div>
              {viewingSelf && (
                <div className="form-actions">
                  <button className="save-button" onClick={save} disabled={busy}>{busy ? "保存中…" : "この日の内容を保存"}</button>
                  {entry?.health_score != null && (
                    <button type="button" className="delete-button" onClick={() => removeHealth(selected)} disabled={busy}>
                      体調の記録のみ削除
                    </button>
                  )}
                  {entry && <button className="delete-button" onClick={remove} disabled={busy}>この日の全記録を削除</button>}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
      {showFloatingHealthButton && (
        <div className="floating-health-bar">
          <button type="button" className="floating-health-btn" onClick={openTodayModal}>
            <HeartPulse size={20} />
            <span>{todayRecorded ? "今日の体調を編集（入力済み）" : "今日の体調を入力"}</span>
          </button>
        </div>
      )}
      <TodayHealthModal
        open={modalOpen}
        dateLabel={formatDate(todayKey)}
        value={modalDraft}
        busy={busy}
        canDelete={todayRecorded}
        onChange={setModalDraft}
        onSave={saveTodayHealth}
        onDelete={() => removeHealth(todayKey)}
        onClose={() => setModalOpen(false)}
      />
      <footer className="footer">上土出席体調管理アプリ <span>毎日の記録を大切に。</span></footer>
    </div>
  );
}

function UserRow({ user, me, busy, onSave, onDelete }: { user: AppUser; me: AppUser; busy: boolean; onSave: (u: AppUser, n: string, r: string) => void; onDelete: (u: AppUser) => void }) {
  const [name, setName] = useState(user.name);
  const [role, setRole] = useState(user.role);
  useEffect(() => { setName(user.name); setRole(user.role); }, [user.name, user.role]);
  return (
    <div className="user-row">
      <div className="user-row-top">
        <span className="avatar large">{user.name.slice(0, 1).toUpperCase()}</span>
        <div className="user-identity"><b>{user.name}</b><span>{user.email}</span><small>ID: {user.id}</small></div>
        <span className="role-badge">{roleLabel[user.role]}</span>
      </div>
      <div className="user-row-edit">
        <label>ユーザー名<input value={name} onChange={e => setName(e.target.value)} maxLength={80} /></label>
        <label>
          権限
          <select value={role} onChange={e => setRole(e.target.value as AppUser["role"])} disabled={me.role !== "admin" || me.id === user.id}>
            <option value="participant">利用者</option>
            <option value="staff">職員</option>
            <option value="admin">管理者</option>
          </select>
        </label>
        <button className="small-save" disabled={busy || !name.trim() || (name === user.name && role === user.role)} onClick={() => onSave(user, name, role)}>保存</button>
        {user.id !== me.id && (
          <button className="small-delete" disabled={busy || (me.role !== "admin" && user.role === "admin")} onClick={() => onDelete(user)}>削除</button>
        )}
      </div>
    </div>
  );
}
