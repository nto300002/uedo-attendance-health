import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, CalendarDays, ChevronLeft, ChevronRight, HeartPulse, ShieldCheck, UserPlus, Users, X } from "lucide-react";
import {
  addUser,
  deleteUser,
  getSettingHealth,
  getUsers,
  updateUser,
  type AppUser,
  type Role,
  type SettingHealthItem,
} from "../lib/demo-store";
import { healthScoreToLabel, isUnhealthyScore } from "../lib/health";

type HealthFilter = "all" | "unhealthy" | "interview" | "recorded" | "unset";

const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
const roleLabel: Record<string, string> = { admin: "管理者", staff: "職員", participant: "利用者", kiosk: "共通アカウント" };
const attendanceLabel: Record<string, string> = { yes: "出席", no: "欠席", unset: "未報告" };
const pad = (n: number) => String(n).padStart(2, "0");
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const shiftDate = (s: string, deltaDays: number) => { const [y, m, d] = s.split("-").map(Number); return dateKey(new Date(y, m - 1, d + deltaDays)); };
const formatDate = (s: string) => { const [y, m, d] = s.split("-").map(Number); return `${y}年${m}月${d}日（${weekdays[new Date(y, m - 1, d).getDay()]}）`; };

export default function SettingClient({
  initialUser,
  onBack,
}: {
  initialUser: AppUser;
  onBack: () => void;
}) {
  const todayKey = useMemo(() => dateKey(new Date()), []);
  const [tab, setTab] = useState<"health" | "roles">("health");
  const [me, setMe] = useState<AppUser>(initialUser);
  const [date, setDate] = useState(todayKey);
  const [filter, setFilter] = useState<HealthFilter>("all");
  const [canViewKiosk, setCanViewKiosk] = useState(initialUser.role === "staff");
  const [healthItems, setHealthItems] = useState<SettingHealthItem[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [newMemberName, setNewMemberName] = useState("");
  const [message, setMessage] = useState("");

  const loadHealth = useCallback(() => {
    const data = getSettingHealth(date);
    setMe(data.me);
    setCanViewKiosk(data.canViewKiosk);
    setHealthItems(data.items);
  }, [date]);

  const loadUsers = useCallback(() => {
    const data = getUsers();
    setMe(data.me);
    setUsers(data.users);
  }, []);

  useEffect(() => {
    if (tab === "health") loadHealth();
    else loadUsers();
  }, [tab, loadHealth, loadUsers, initialUser]);

  const sortedHealthItems = useMemo(() => {
    return [...healthItems].sort((a, b) => {
      const rank = (item: SettingHealthItem) => isUnhealthyScore(item.health_score) ? 1 : item.wants_interview === 1 ? 2 : item.health_score != null ? 3 : 4;
      return rank(a) - rank(b) || (a.health_score ?? 99) - (b.health_score ?? 99) || a.name.localeCompare(b.name);
    });
  }, [healthItems]);

  const filteredHealthItems = useMemo(() => {
    return sortedHealthItems.filter(item => {
      if (filter === "unhealthy") return isUnhealthyScore(item.health_score);
      if (filter === "interview") return item.wants_interview === 1;
      if (filter === "recorded") return item.health_score != null || item.wants_interview === 1;
      if (filter === "unset") return item.health_score == null && item.wants_interview === 0;
      return true;
    });
  }, [sortedHealthItems, filter]);

  const recordedCount = healthItems.filter(i => i.health_score != null || i.wants_interview === 1).length;
  const unhealthyCount = healthItems.filter(i => isUnhealthyScore(i.health_score)).length;
  const interviewCount = healthItems.filter(i => i.wants_interview === 1).length;
  const unsetCount = healthItems.length - recordedCount;

  function handleAddMember() {
    try {
      const trimmed = newMemberName.trim();
      if (!trimmed) return;
      addUser(trimmed);
      setNewMemberName("");
      loadUsers();
      setMessage(`「${trimmed}」を利用者名簿に追加しました`);
    } catch (e) { setMessage((e as Error).message); }
  }

  function handleUpdateUser(user: AppUser, name: string, role: Role) {
    try {
      updateUser(user.id, name, user.id !== me.id && role !== user.role ? role : undefined);
      loadUsers();
      setMessage("ユーザー情報を更新しました");
    } catch (e) { setMessage((e as Error).message); }
  }

  function handleDeleteUser(user: AppUser) {
    if (!confirm(`${user.name}さんと全記録を削除しますか？`)) return;
    try {
      deleteUser(user.id);
      loadUsers();
      setMessage("利用者を削除しました");
    } catch (e) { setMessage((e as Error).message); }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark"><CalendarDays size={25} /></div>
          <div><strong>asobe出席体調管理</strong><small>管理・設定（/setting）</small></div>
        </div>
        <div className="header-actions">
          <span className="user-chip">
            <span className="avatar">{me.name.slice(0, 1).toUpperCase()}</span>
            <span className="user-text"><b>{me.name}</b><small>{roleLabel[me.role] || me.role}</small></span>
          </span>
        </div>
      </header>
      <main className="main">
        <div className="intro">
          <div>
            <p className="eyebrow">MANAGEMENT &amp; SETTINGS · DEMO</p>
            <h1>管理・体調一覧</h1>
            <p>体調管理の一覧確認と、利用者登録・権限設定を切り替えられます。</p>
          </div>
        </div>
        <div className="setting-nav-stack">
          <div className="setting-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "health"} className={`setting-tab ${tab === "health" ? "active" : ""}`} onClick={() => setTab("health")}><HeartPulse size={17} /> 体調管理</button>
            <button type="button" role="tab" aria-selected={tab === "roles"} className={`setting-tab ${tab === "roles" ? "active" : ""}`} onClick={() => setTab("roles")}><ShieldCheck size={17} /> 利用者登録・権限設定</button>
          </div>
          <button type="button" className="secondary-button setting-back-link" onClick={onBack}><ArrowLeft size={17} /> カレンダーに戻る</button>
        </div>
        {message && (
          <div className="notice" role="status">
            {message}
            <button onClick={() => setMessage("")} aria-label="閉じる"><X size={16} /></button>
          </div>
        )}
        {tab === "health" ? (
          <section className="settings-card">
            <div className="setting-health-header">
              <div className="card-heading setting-heading-noborder">
                <div className="heading-icon green"><HeartPulse size={21} /></div>
                <div><h2>{formatDate(date)} の体調・面談希望一覧</h2><p>全利用者の体調スコア・不調内容・面談希望を一覧で確認できます。</p></div>
              </div>
              <div className="month-actions setting-date-controls">
                <button type="button" onClick={() => setDate(d => shiftDate(d, -1))} aria-label="前日"><ChevronLeft size={19} /></button>
                <button type="button" className="today-button" onClick={() => setDate(todayKey)}>今日</button>
                <button type="button" onClick={() => setDate(d => shiftDate(d, 1))} aria-label="翌日"><ChevronRight size={19} /></button>
                <input type="date" className="setting-date-input" value={date} onChange={e => e.target.value && setDate(e.target.value)} aria-label="日付を選択" />
              </div>
            </div>
            {!canViewKiosk && (
              <div className="privacy-banner" role="note">
                管理者権限では共通アカウントから入力された体調内容は閲覧できません（職員権限のみ閲覧可能）。
              </div>
            )}
            <div className="setting-summary-grid">
              <div className="setting-stat"><span>記録済み</span><strong>{recordedCount} / {healthItems.length}名</strong></div>
              <div className="setting-stat warn"><span>⚠️ 体調不良</span><strong>{unhealthyCount}名</strong></div>
              <div className="setting-stat interview"><span>💬 面談希望</span><strong>{interviewCount}名</strong></div>
              <div className="setting-stat muted"><span>未入力</span><strong>{unsetCount}名</strong></div>
            </div>
            <div className="setting-filter-bar">
              {([["all", `すべて (${healthItems.length})`], ["unhealthy", `⚠️ 体調不良 (${unhealthyCount})`], ["interview", `💬 面談希望 (${interviewCount})`], ["recorded", `記録済み (${recordedCount})`], ["unset", `未入力 (${unsetCount})`]] as [HealthFilter, string][]).map(([key, label]) => (
                <button key={key} type="button" className={`setting-filter-btn ${filter === key ? "active" : ""}`} onClick={() => setFilter(key)}>{label}</button>
              ))}
            </div>
            <div className="setting-health-list">
              {filteredHealthItems.length === 0 ? <p className="setting-empty">該当する記録はありません。</p> : filteredHealthItems.map(item => {
                const unhealthy = isUnhealthyScore(item.health_score);
                return (
                  <div key={item.user_id} className={`setting-health-card ${unhealthy ? "unhealthy" : item.health_score != null ? "recorded" : "unset"}`}>
                    <div className="setting-health-card-top">
                      <div className="setting-health-person">
                        <b>{item.name}</b>
                        <span className="role-badge">{roleLabel[item.role] || item.role}</span>
                        <span className="attendance-chip">{item.planned ? "通所予定" : "予定なし"} / {attendanceLabel[item.attended] || "未報告"}</span>
                        {canViewKiosk && item.health_source && <span className={`source-chip ${item.health_source}`}>{item.health_source === "kiosk" ? "共通端末" : "個人"}</span>}
                      </div>
                      <div className="popover-alert-badges">
                        {item.health_score != null ? <span className={`score-pill ${unhealthy ? "unhealthy" : "good"}`}>{item.health_score}/5 {healthScoreToLabel(item.health_score)}</span> : <span className="score-pill unset">未入力</span>}
                        {item.wants_interview === 1 && <span className="interview-pill">💬 面談希望</span>}
                      </div>
                    </div>
                    {item.symptom_category && <div className="popover-alert-category">原因・症状: {item.symptom_category}</div>}
                    {item.symptom_detail && <p className="popover-alert-detail">{item.symptom_detail}</p>}
                  </div>
                );
              })}
            </div>
          </section>
        ) : (
          <section className="settings-card">
            <div className="card-heading">
              <div className="heading-icon purple"><Users size={21} /></div>
              <div><h2>利用者登録・権限設定</h2><p>{me.role === "admin" ? "他ユーザーの権限変更と名簿追加ができます。自分の権限は変更できません。" : "利用者の名簿追加と、他ユーザーを「職員」へ昇格させることができます。"}</p></div>
              <span className="count-pill">{users.length} 名</span>
            </div>
            <div className="add-member-box">
              <label htmlFor="new-member-name">共通端末プルダウン用の利用者を追加</label>
              <div className="add-member-row">
                <input id="new-member-name" className="text-input" value={newMemberName} onChange={e => setNewMemberName(e.target.value)} maxLength={80} placeholder="例：山田 太郎" />
                <button type="button" className="add-member-btn" onClick={handleAddMember} disabled={!newMemberName.trim()}><UserPlus size={16} /> 利用者を追加</button>
              </div>
            </div>
            <div className="users-list">
              {users.map(user => <SettingUserRow key={user.id} user={user} me={me} onSave={handleUpdateUser} onDelete={handleDeleteUser} />)}
            </div>
          </section>
        )}
      </main>
      <footer className="footer">asobe出席体調管理アプリ（デモ版） <span>データはブラウザの localStorage に保存されます。</span></footer>
    </div>
  );
}

function SettingUserRow({ user, me, onSave, onDelete }: { user: AppUser; me: AppUser; onSave: (u: AppUser, n: string, r: Role) => void; onDelete: (u: AppUser) => void }) {
  const [name, setName] = useState(user.name);
  const [role, setRole] = useState<Role>(user.role);
  useEffect(() => { setName(user.name); setRole(user.role); }, [user.name, user.role]);
  const isSelf = me.id === user.id;
  const canEditRole = !isSelf && (me.role === "admin" || (me.role === "staff" && user.role === "participant"));
  return (
    <div className="user-row">
      <div className="user-row-top">
        <span className="avatar large">{user.name.slice(0, 1).toUpperCase()}</span>
        <div className="user-identity"><b>{user.name}{isSelf ? "（自分）" : ""}</b><span>{user.email || "名簿登録（メールなし）"}</span><small>ID: {user.id}</small></div>
        <span className="role-badge">{roleLabel[user.role] || user.role}</span>
      </div>
      <div className="user-row-edit">
        <label>ユーザー名<input value={name} onChange={e => setName(e.target.value)} maxLength={80} /></label>
        <label>権限<select value={role} onChange={e => setRole(e.target.value as Role)} disabled={!canEditRole}>{me.role === "admin" ? <><option value="participant">利用者</option><option value="staff">職員</option><option value="admin">管理者</option><option value="kiosk">共通アカウント</option></> : <><option value={user.role}>{roleLabel[user.role] || user.role}</option>{user.role === "participant" && <option value="staff">職員（昇格）</option>}</>}</select></label>
        <button className="small-save" disabled={!name.trim() || (name === user.name && role === user.role)} onClick={() => onSave(user, name, role)}>保存</button>
        {!isSelf && <button className="small-delete" disabled={me.role !== "admin" && user.role === "admin"} onClick={() => onDelete(user)}>削除</button>}
      </div>
    </div>
  );
}
