"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, CalendarDays, ChevronLeft, ChevronRight, HeartPulse, LogOut, Pencil, Search, ShieldCheck, Trash2, UserPlus, Users, X } from "lucide-react";
import type { AppUser } from "../server";
import { healthScoreToLabel, isUnhealthyScore } from "@/lib/health";
import { matchesKanaSearch } from "@/lib/kana";
import { HealthFormFields, emptyHealthDraft, type HealthDraft } from "../health-fields";

type SettingHealthItem = {
  user_id: string;
  name: string;
  name_kana?: string;
  role: string;
  planned: number;
  attended: string;
  health_score: number | null;
  symptom_category: string;
  symptom_detail: string;
  wants_interview: number;
  health_source: string;
  updated_at: string | null;
};

type HealthFilter = "all" | "unhealthy" | "interview" | "recorded" | "unset";

const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
const roleLabel: Record<string, string> = {
  admin: "管理者",
  staff: "職員",
  participant: "利用者",
  kiosk: "共通アカウント",
};
const attendanceLabel: Record<string, string> = { yes: "出席", no: "欠席", unset: "未報告" };
const pad = (n: number) => String(n).padStart(2, "0");
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const shiftDate = (s: string, deltaDays: number) => {
  const [y, m, d] = s.split("-").map(Number);
  const next = new Date(y, m - 1, d + deltaDays);
  return dateKey(next);
};
const formatDate = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return `${y}年${m}月${d}日（${weekdays[new Date(y, m - 1, d).getDay()]}）`;
};

export default function SettingClient({ initialUser, signOutPath }: { initialUser: AppUser; signOutPath: string }) {
  const todayKey = useMemo(() => dateKey(new Date()), []);
  const [tab, setTab] = useState<"health" | "roles">("health");
  const [me, setMe] = useState<AppUser>(initialUser);
  const [date, setDate] = useState(todayKey);
  const [filter, setFilter] = useState<HealthFilter>("all");
  const [healthSearch, setHealthSearch] = useState("");
  const [showStaff, setShowStaff] = useState(false);
  const [canViewKiosk, setCanViewKiosk] = useState(initialUser.role === "staff");
  const [healthItems, setHealthItems] = useState<SettingHealthItem[]>([]);
  const [editingItem, setEditingItem] = useState<SettingHealthItem | null>(null);
  const [editDraft, setEditDraft] = useState<HealthDraft>(emptyHealthDraft);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [newMemberName, setNewMemberName] = useState("");
  const [newMemberKana, setNewMemberKana] = useState("");
  const [newMemberPreferHiragana, setNewMemberPreferHiragana] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 4500);
    return () => clearTimeout(timer);
  }, [message]);

  const loadHealth = useCallback(async () => {
    const res = await fetch(`/api/setting/health?date=${date}`, { cache: "no-store" });
    const data = (await res.json()) as {
      me: AppUser;
      canViewKiosk: boolean;
      items: SettingHealthItem[];
      error?: string;
    };
    if (!res.ok) throw new Error(data.error || "体調一覧の読み込みに失敗しました");
    setMe(data.me);
    setCanViewKiosk(data.canViewKiosk);
    setHealthItems(data.items || []);
  }, [date]);

  const loadUsers = useCallback(async () => {
    const res = await fetch("/api/users", { cache: "no-store" });
    const data = (await res.json()) as { me: AppUser; users: AppUser[]; error?: string };
    if (!res.ok) throw new Error(data.error || "ユーザー一覧の読み込みに失敗しました");
    setMe(data.me);
    setUsers(data.users || []);
  }, []);

  useEffect(() => {
    if (tab === "health") {
      loadHealth().catch(e => setMessage((e as Error).message));
    } else {
      loadUsers().catch(e => setMessage((e as Error).message));
    }
  }, [tab, loadHealth, loadUsers]);

  const roleFilteredItems = useMemo(
    () => (showStaff ? healthItems : healthItems.filter(item => item.role !== "staff")),
    [healthItems, showStaff],
  );

  const sortedHealthItems = useMemo(() => {
    return [...roleFilteredItems].sort((a, b) => {
      const rank = (item: SettingHealthItem) => {
        if (isUnhealthyScore(item.health_score)) return 1;
        if (item.wants_interview === 1) return 2;
        if (item.health_score != null) return 3;
        return 4;
      };
      return (
        rank(a) - rank(b) ||
        (a.health_score ?? 99) - (b.health_score ?? 99) ||
        a.name.localeCompare(b.name)
      );
    });
  }, [roleFilteredItems]);

  const filteredHealthItems = useMemo(() => {
    return sortedHealthItems.filter(item => {
      if (!matchesKanaSearch(item, healthSearch)) return false;
      if (filter === "unhealthy") return isUnhealthyScore(item.health_score);
      if (filter === "interview") return item.wants_interview === 1;
      if (filter === "recorded") return item.health_score != null || item.wants_interview === 1;
      if (filter === "unset") return item.health_score == null && item.wants_interview === 0;
      return true;
    });
  }, [sortedHealthItems, filter, healthSearch]);

  const filteredUsers = useMemo(
    () => users.filter(user => matchesKanaSearch(user, userSearch)),
    [users, userSearch],
  );

  const recordedCount = roleFilteredItems.filter(i => i.health_score != null || i.wants_interview === 1).length;
  const unhealthyCount = roleFilteredItems.filter(i => isUnhealthyScore(i.health_score)).length;
  const interviewCount = roleFilteredItems.filter(i => i.wants_interview === 1).length;
  const unsetCount = roleFilteredItems.length - recordedCount;

  function openHealthEditor(item: SettingHealthItem) {
    setEditingItem(item);
    setEditDraft({
      healthScore: item.health_score ?? null,
      symptomCategory: item.symptom_category || "",
      symptomDetail: item.symptom_detail || "",
      wantsInterview: item.wants_interview === 1,
    });
  }

  async function saveEditedHealth() {
    if (!editingItem || editDraft.healthScore == null) return;
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/setting/health", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: editingItem.user_id,
          date,
          ...editDraft,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "体調の更新に失敗しました");
      const targetName = editingItem.name;
      setEditingItem(null);
      await loadHealth();
      setMessage(`${targetName}さんの体調を更新しました`);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteEditedHealth() {
    if (!editingItem) return;
    if (!confirm(`${editingItem.name}さんの${formatDate(date)}の体調記録を削除しますか？`)) return;
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch(
        `/api/setting/health?userId=${encodeURIComponent(editingItem.user_id)}&date=${date}`,
        { method: "DELETE" },
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "体調の削除に失敗しました");
      const targetName = editingItem.name;
      setEditingItem(null);
      await loadHealth();
      setMessage(`${targetName}さんの体調記録を削除しました`);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function addMember() {
    const trimmed = newMemberName.trim();
    const trimmedKana = newMemberKana.trim();
    if (!trimmed) return;
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmed,
          name_kana: trimmedKana,
          prefer_hiragana: newMemberPreferHiragana,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "登録に失敗しました");
      setNewMemberName("");
      setNewMemberKana("");
      setNewMemberPreferHiragana(false);
      await loadUsers();
      setMessage(`「${trimmed}」を利用者名簿に追加しました`);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function updateUser(user: AppUser, name: string, nameKana: string, preferHiragana: boolean, role: string) {
    setBusy(true);
    setMessage("");
    try {
      const payload: Record<string, string | boolean> = {
        id: user.id,
        name,
        name_kana: nameKana.trim(),
        prefer_hiragana: preferHiragana,
      };
      if (user.id !== me.id && role !== user.role) {
        payload.role = role;
      }
      const res = await fetch("/api/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "更新に失敗しました");
      await loadUsers();
      setMessage("ユーザー情報を更新しました");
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
      await loadUsers();
      setMessage("利用者を削除しました");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark"><CalendarDays size={25} /></div>
          <div>
            <strong>asobe出席体調管理</strong>
            <small>管理・設定（/setting）</small>
          </div>
        </div>
        <div className="header-actions">
          <span className="user-chip">
            <span className="avatar">{me.name.slice(0, 1).toUpperCase()}</span>
            <span className="user-text">
              <b>{me.name}</b>
              <small>{roleLabel[me.role] || me.role}</small>
            </span>
          </span>
          <a className="icon-button" href={signOutPath} target="_top" aria-label="ログアウト">
            <LogOut size={20} />
          </a>
        </div>
      </header>

      <main className="main setting-main">
        <div className="intro">
          <div>
            <p className="eyebrow">MANAGEMENT &amp; SETTINGS</p>
            <h1>管理・体調一覧</h1>
            <p>体調管理の一覧確認と、利用者登録・権限設定を切り替えられます。</p>
          </div>
        </div>

        <div className="setting-back-sticky">
          <a className="secondary-button setting-back-link" href="/">
            <ArrowLeft size={17} /> カレンダーに戻る
          </a>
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
                <div>
                  <h2>{formatDate(date)} の体調・面談希望一覧</h2>
                  <p>全利用者の体調スコア・不調内容・面談希望を一覧で確認できます。</p>
                </div>
              </div>
              <div className="month-actions setting-date-controls">
                <button type="button" onClick={() => setDate(d => shiftDate(d, -1))} aria-label="前日">
                  <ChevronLeft size={19} />
                </button>
                <button type="button" className="today-button" onClick={() => setDate(todayKey)}>
                  今日
                </button>
                <button type="button" onClick={() => setDate(d => shiftDate(d, 1))} aria-label="翌日">
                  <ChevronRight size={19} />
                </button>
                <input
                  type="date"
                  className="setting-date-input"
                  value={date}
                  onChange={e => e.target.value && setDate(e.target.value)}
                  aria-label="日付を選択"
                />
              </div>
            </div>

            {!canViewKiosk && (
              <div className="privacy-banner" role="note">
                管理者権限では共通アカウントから入力された体調内容は閲覧できません（職員権限のみ閲覧可能）。
              </div>
            )}

            <div className="setting-summary-grid">
              <div className="setting-stat">
                <span>記録済み</span>
                <strong>{recordedCount} / {roleFilteredItems.length}名</strong>
              </div>
              <div className="setting-stat warn">
                <span>⚠️ 体調不良</span>
                <strong>{unhealthyCount}名</strong>
              </div>
              <div className="setting-stat interview">
                <span>💬 面談希望</span>
                <strong>{interviewCount}名</strong>
              </div>
              <div className="setting-stat muted">
                <span>未入力</span>
                <strong>{unsetCount}名</strong>
              </div>
            </div>

            <div className="setting-filter-bar" role="group" aria-label="絞り込み">
              {([
                ["all", `すべて (${roleFilteredItems.length})`],
                ["unhealthy", `⚠️ 体調不良 (${unhealthyCount})`],
                ["interview", `💬 面談希望 (${interviewCount})`],
                ["recorded", `記録済み (${recordedCount})`],
                ["unset", `未入力 (${unsetCount})`],
              ] as [HealthFilter, string][]).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`setting-filter-btn ${filter === key ? "active" : ""}`}
                  onClick={() => setFilter(key)}
                >
                  {label}
                </button>
              ))}
              <label className="setting-staff-toggle">
                <input
                  type="checkbox"
                  checked={showStaff}
                  onChange={e => setShowStaff(e.target.checked)}
                />
                <span>職員も表示</span>
              </label>
            </div>

            <div className="setting-search-bar">
              <Search size={16} className="setting-search-icon" />
              <input
                type="search"
                className="setting-search-input"
                value={healthSearch}
                onChange={e => setHealthSearch(e.target.value)}
                placeholder="カナ・ふりがな・氏名で絞り込み（例：あきやま / アキヤマ / 秋山）"
                aria-label="カナ・氏名で絞り込み"
              />
              {healthSearch && (
                <button
                  type="button"
                  className="setting-search-clear"
                  onClick={() => setHealthSearch("")}
                  aria-label="検索をクリア"
                >
                  <X size={15} />
                </button>
              )}
              {healthSearch && (
                <span className="setting-search-count">{filteredHealthItems.length} 件</span>
              )}
            </div>

            <div className="setting-health-list">
              {filteredHealthItems.length === 0 ? (
                <p className="setting-empty">該当する記録はありません。</p>
              ) : (
                filteredHealthItems.map(item => {
                  const unhealthy = isUnhealthyScore(item.health_score);
                  const displayRole = me.role === "staff" && item.role === "admin" ? "participant" : item.role;
                  return (
                    <div
                      key={item.user_id}
                      className={`setting-health-card ${unhealthy ? "unhealthy" : item.health_score != null ? "recorded" : "unset"}`}
                    >
                      <div className="setting-health-card-top">
                        <div className="setting-health-person">
                          <b>{item.name}</b>
                          <span className="role-badge">{roleLabel[displayRole] || displayRole}</span>
                          <span className="attendance-chip">
                            {item.planned ? "通所予定" : "予定なし"} / {attendanceLabel[item.attended] || "未報告"}
                          </span>
                          {canViewKiosk && item.health_source && (
                            <span className={`source-chip ${item.health_source}`}>
                              {item.health_source === "kiosk" ? "共通端末" : "個人"}
                            </span>
                          )}
                        </div>
                        <div className="popover-alert-badges">
                          {item.health_score != null ? (
                            <span className={`score-pill ${unhealthy ? "unhealthy" : "good"}`}>
                              {item.health_score}/5 {healthScoreToLabel(item.health_score)}
                            </span>
                          ) : (
                            <span className="score-pill unset">未入力</span>
                          )}
                          {item.wants_interview === 1 && <span className="interview-pill">💬 面談希望</span>}
                          <button
                            type="button"
                            className="setting-edit-health-btn"
                            onClick={() => openHealthEditor(item)}
                            disabled={busy}
                          >
                            <Pencil size={13} /> 編集
                          </button>
                        </div>
                      </div>
                      {item.symptom_category && (
                        <div className="popover-alert-category">原因・症状: {item.symptom_category}</div>
                      )}
                      {item.symptom_detail && (
                        <p className="popover-alert-detail">{item.symptom_detail}</p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>
        ) : (
          <section className="settings-card">
            <div className="card-heading">
              <div className="heading-icon purple"><Users size={21} /></div>
              <div>
                <h2>利用者登録・権限設定</h2>
                <p>
                  {me.role === "admin"
                    ? "他ユーザーの権限変更（利用者・職員・管理者・共通アカウント）と名簿追加ができます。自分の権限は変更できません。"
                    : "利用者の名簿追加と、他ユーザーを「職員」へ昇格させることができます。自分の権限は変更できません。"}
                </p>
              </div>
              <span className="count-pill">{users.length} 名</span>
            </div>

            <div className="add-member-box">
              <label htmlFor="new-member-name">共通端末用の利用者を追加（氏名・ふりがな）</label>
              <div className="add-member-row add-member-row-kana">
                <input
                  id="new-member-name"
                  className="text-input"
                  value={newMemberName}
                  onChange={e => setNewMemberName(e.target.value)}
                  maxLength={80}
                  placeholder="氏名（例：秋山 太郎）"
                  disabled={busy}
                />
                <input
                  id="new-member-kana"
                  className="text-input"
                  value={newMemberKana}
                  onChange={e => setNewMemberKana(e.target.value)}
                  maxLength={120}
                  placeholder="ふりがな（例：あきやま たろう）"
                  disabled={busy}
                />
                <button
                  type="button"
                  className="add-member-btn"
                  onClick={addMember}
                  disabled={busy || !newMemberName.trim()}
                >
                  <UserPlus size={16} /> 利用者を追加
                </button>
              </div>
              <label className="add-member-hiragana-check">
                <input
                  type="checkbox"
                  checked={newMemberPreferHiragana}
                  onChange={e => setNewMemberPreferHiragana(e.target.checked)}
                  disabled={busy}
                />
                <span>共通端末でデフォルトをひらがな表示にする</span>
              </label>
            </div>

            <div className="setting-search-bar setting-search-bar-users">
              <Search size={16} className="setting-search-icon" />
              <input
                type="search"
                className="setting-search-input"
                value={userSearch}
                onChange={e => setUserSearch(e.target.value)}
                placeholder="カナ・ふりがな・氏名で絞り込み（例：あきやま / アキヤマ / 秋山）"
                aria-label="利用者をカナ・氏名で絞り込み"
              />
              {userSearch && (
                <button
                  type="button"
                  className="setting-search-clear"
                  onClick={() => setUserSearch("")}
                  aria-label="検索をクリア"
                >
                  <X size={15} />
                </button>
              )}
              {userSearch && (
                <span className="setting-search-count">
                  {filteredUsers.length} / {users.length} 名
                </span>
              )}
            </div>

            <div className="users-list">
              {filteredUsers.length === 0 ? (
                <p className="setting-empty">該当する利用者は見つかりませんでした。</p>
              ) : (
                filteredUsers.map(user => (
                  <SettingUserRow
                    key={user.id}
                    user={user}
                    me={me}
                    busy={busy}
                    onSave={updateUser}
                    onDelete={deleteUser}
                  />
                ))
              )}
            </div>
          </section>
        )}
      </main>
      {editingItem && (
        <div
          className="health-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="setting-health-edit-title"
          onClick={e => {
            if (e.target === e.currentTarget && !busy) setEditingItem(null);
          }}
        >
          <div className="health-modal">
            <div className="health-modal-header">
              <div className="health-modal-title">
                <div className="heading-icon green"><HeartPulse size={21} /></div>
                <div>
                  <span className="section-label">EDIT MEMBER HEALTH</span>
                  <h2 id="setting-health-edit-title">{editingItem.name}さんの体調を編集</h2>
                  <p className="health-modal-date">{formatDate(date)}</p>
                </div>
              </div>
              <button type="button" className="icon-button" onClick={() => setEditingItem(null)} disabled={busy} aria-label="閉じる">
                <X size={19} />
              </button>
            </div>
            <div className="health-modal-body">
              <HealthFormFields
                value={editDraft}
                onChange={setEditDraft}
                disabled={busy}
                allowClearScore={false}
                idPrefix="setting-edit-health"
              />
            </div>
            <div className="health-modal-actions">
              <button type="button" className="secondary-button" onClick={() => setEditingItem(null)} disabled={busy}>
                キャンセル
              </button>
              <button
                type="button"
                className="save-button"
                onClick={saveEditedHealth}
                disabled={busy || editDraft.healthScore == null}
              >
                {busy ? "保存中…" : "体調を保存する"}
              </button>
            </div>
            {editingItem.health_score != null && (
              <div className="health-modal-delete-row">
                <button type="button" className="modal-delete-btn" onClick={deleteEditedHealth} disabled={busy}>
                  <Trash2 size={15} />
                  <span>この日の体調記録を削除する</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      <div className="setting-tabs-dock">
        <div className="setting-tabs" role="tablist" aria-label="管理メニュー">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "health"}
            className={`setting-tab ${tab === "health" ? "active" : ""}`}
            onClick={() => setTab("health")}
          >
            <HeartPulse size={17} /> 体調管理
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "roles"}
            className={`setting-tab ${tab === "roles" ? "active" : ""}`}
            onClick={() => setTab("roles")}
          >
            <ShieldCheck size={17} /> 利用者登録・権限設定
          </button>
        </div>
      </div>
      <footer className="footer">asobe出席体調管理アプリ <span>毎日の記録を大切に。</span></footer>
    </div>
  );
}

function SettingUserRow({
  user,
  me,
  busy,
  onSave,
  onDelete,
}: {
  user: AppUser;
  me: AppUser;
  busy: boolean;
  onSave: (u: AppUser, n: string, k: string, ph: boolean, r: string) => void;
  onDelete: (u: AppUser) => void;
}) {
  const [name, setName] = useState(user.name);
  const [nameKana, setNameKana] = useState(user.name_kana || "");
  const [preferHiragana, setPreferHiragana] = useState(user.prefer_hiragana === 1);
  const [role, setRole] = useState<AppUser["role"]>(user.role);
  useEffect(() => {
    setName(user.name);
    setNameKana(user.name_kana || "");
    setPreferHiragana(user.prefer_hiragana === 1);
    setRole(user.role);
  }, [user.name, user.name_kana, user.prefer_hiragana, user.role]);

  const isSelf = me.id === user.id;
  // 管理者: 自分以外の全ロール変更可 / 職員: 自分以外かつ admin/staff/kiosk 以外（participant）を staff へ昇格可
  const canEditRole =
    !isSelf && (me.role === "admin" || (me.role === "staff" && user.role === "participant"));
  const unchanged =
    name === user.name &&
    nameKana.trim() === (user.name_kana || "") &&
    preferHiragana === (user.prefer_hiragana === 1) &&
    role === user.role;

  return (
    <div className="user-row">
      <div className="user-row-top">
        <span className="avatar large">{user.name.slice(0, 1).toUpperCase()}</span>
        <div className="user-identity">
          <b>
            {user.name}{isSelf ? "（自分）" : ""}
            {user.name_kana ? <em className="user-kana-tag">{user.name_kana}</em> : null}
            {user.prefer_hiragana === 1 ? <em className="user-hiragana-tag">ひらがな標準</em> : null}
          </b>
          <span>{user.email || "名簿登録（メールなし）"}</span>
          <small>ID: {user.id}</small>
        </div>
        <span className="role-badge">{roleLabel[user.role] || user.role}</span>
      </div>
      <div className="user-row-edit user-row-edit-kana">
        <label>
          ユーザー名
          <input value={name} onChange={e => setName(e.target.value)} maxLength={80} />
        </label>
        <label>
          ふりがな（かな）
          <input
            value={nameKana}
            onChange={e => setNameKana(e.target.value)}
            maxLength={120}
            placeholder="例：あきやま たろう"
          />
        </label>
        <label>
          権限
          <select
            value={role}
            onChange={e => setRole(e.target.value as AppUser["role"])}
            disabled={!canEditRole}
          >
            {me.role === "admin" ? (
              <>
                <option value="participant">利用者</option>
                <option value="staff">職員</option>
                <option value="admin">管理者</option>
                <option value="kiosk">共通アカウント</option>
              </>
            ) : (
              <>
                <option value={user.role}>{roleLabel[user.role] || user.role}</option>
                {user.role === "participant" && <option value="staff">職員（昇格）</option>}
              </>
            )}
          </select>
        </label>
        <button
          className="small-save"
          disabled={busy || !name.trim() || unchanged}
          onClick={() => onSave(user, name, nameKana, preferHiragana, role)}
        >
          保存
        </button>
        {!isSelf && (
          <button
            className="small-delete"
            disabled={busy || (me.role !== "admin" && user.role === "admin")}
            onClick={() => onDelete(user)}
          >
            削除
          </button>
        )}
      </div>
      <div className="user-row-hiragana-bar">
        <label className="user-hiragana-check">
          <input
            type="checkbox"
            checked={preferHiragana}
            onChange={e => setPreferHiragana(e.target.checked)}
            disabled={busy}
          />
          <span>共通端末でデフォルトをひらがな表示にする</span>
        </label>
      </div>
    </div>
  );
}
