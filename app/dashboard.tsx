"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  HeartPulse,
  Lock,
  LogOut,
  Settings2,
  UserRound,
  X,
} from "lucide-react";
import type { AppUser, Entry, Attendance, HealthAlert } from "./server";
import ManagerBoard from "./manager-board";
import { HealthFormFields, TodayHealthModal, emptyHealthDraft, type HealthDraft } from "./health-fields";
import KioskSwitcherModal, { type KioskMemberOption } from "./kiosk-switcher-modal";
import { KIOSK_IDLE_LOCK_MS } from "@/lib/pin";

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

export default function Dashboard({ initialUser, signOutPath }: { initialUser: AppUser; signOutPath: string }) {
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
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  // 共通端末（kiosk）用ステート
  const isKiosk = me.role === "kiosk";
  const [kioskLocked, setKioskLocked] = useState(initialUser.role === "kiosk");
  const [activeMember, setActiveMember] = useState<AppUser | null>(null);
  const [kioskPinConfigured, setKioskPinConfigured] = useState(true);
  const [kioskMembers, setKioskMembers] = useState<KioskMemberOption[]>([]);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const manager = me.role === "admin" || me.role === "staff";
  const viewingSelf = isKiosk ? !kioskLocked && activeMember !== null : target === me.id;
  const monthKey = `${month.getFullYear()}-${pad(month.getMonth() + 1)}`;
  const entry = entries.find(e => e.date === selected);

  const clearKioskClientState = useCallback((notice?: string) => {
    setKioskLocked(true);
    setActiveMember(null);
    setEntries([]);
    setDraft(empty);
    setTodayEntry(null);
    setModalOpen(false);
    if (notice) setMessage(notice);
  }, []);

  const lockKiosk = useCallback(
    async (notice?: string) => {
      clearKioskClientState(notice);
      try {
        await fetch("/api/kiosk/lock", { method: "POST" });
      } catch {
        // ignore network error on lock
      }
    },
    [clearKioskClientState],
  );

  const loadKioskMembers = useCallback(async () => {
    if (!isKiosk) return;
    const res = await fetch("/api/kiosk/members", { cache: "no-store" });
    const data = (await res.json()) as { pinConfigured?: boolean; members?: KioskMemberOption[]; error?: string };
    if (res.ok) {
      setKioskPinConfigured(Boolean(data.pinConfigured));
      setKioskMembers(data.members || []);
    }
  }, [isKiosk]);

  const loadData = useCallback(async () => {
    const res = await fetch(`/api/data?month=${monthKey}&user=${encodeURIComponent(target)}`, { cache: "no-store" });
    const data = (await res.json()) as {
      me: AppUser;
      locked?: boolean;
      activeMember?: AppUser | null;
      entries: Entry[];
      users?: AppUser[] | null;
      attendance?: Attendance[];
      healthAlerts?: HealthAlert[];
      error?: string;
    };
    if (!res.ok) throw new Error(data.error || "読み込みに失敗しました");
    setMe(data.me);
    if (data.me.role === "kiosk") {
      if (data.locked || !data.activeMember) {
        clearKioskClientState();
        return;
      }
      setKioskLocked(false);
      setActiveMember(data.activeMember);
      setEntries(data.entries || []);
      if (monthKey === todayMonthKey) {
        setTodayEntry((data.entries || []).find(e => e.date === todayKey) ?? null);
      }
      return;
    }
    setEntries(data.entries);
    setUsers(data.users || []);
    setAttendance(data.attendance || []);
    setHealthAlerts(data.healthAlerts || []);
    if (monthKey === todayMonthKey && (target === data.me.id || target === "all")) {
      setTodayEntry(data.entries.find(e => e.date === todayKey && e.user_id === data.me.id) ?? null);
    }
  }, [monthKey, target, todayMonthKey, todayKey, clearKioskClientState]);

  useEffect(() => {
    loadData().catch(e => setMessage((e as Error).message));
  }, [loadData]);

  useEffect(() => {
    if (isKiosk) {
      loadKioskMembers().catch(() => {});
    }
  }, [isKiosk, loadKioskMembers]);

  // 共通端末：3分間無操作で自動ロック
  useEffect(() => {
    if (!isKiosk || kioskLocked) {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      return;
    }
    const resetTimer = () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      idleTimerRef.current = setTimeout(() => {
        lockKiosk("3分間操作がなかったため自動的にロックしました。");
      }, KIOSK_IDLE_LOCK_MS);
    };
    resetTimer();
    const events: (keyof WindowEventMap)[] = ["pointerdown", "keydown", "touchstart"];
    for (const ev of events) window.addEventListener(ev, resetTimer, { passive: true });
    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      for (const ev of events) window.removeEventListener(ev, resetTimer);
    };
  }, [isKiosk, kioskLocked, lockKiosk]);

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

  function openSwitcher() {
    loadKioskMembers().catch(() => {});
    setSwitcherOpen(true);
  }

  function handleKioskUnlocked(member: AppUser) {
    setSwitcherOpen(false);
    setKioskLocked(false);
    setActiveMember(member);
    setMessage(`${member.name}さんに切り替えました（3分間無操作で自動ロックされます）`);
    loadKioskMembers().catch(() => {});
    loadData().catch(e => setMessage((e as Error).message));
  }

  function openTodayModal() {
    const effectiveUserId = isKiosk ? activeMember?.id : me.id;
    const current =
      monthKey === todayMonthKey && (viewingSelf || target === "all")
        ? entries.find(e => e.date === todayKey && e.user_id === effectiveUserId) ?? todayEntry
        : todayEntry;
    setModalDraft(entryToHealthDraft(current));
    setModalOpen(true);
  }

  function handleLockedResponse(res: Response, data: { error?: string; locked?: boolean }) {
    if (res.status === 423 || data.locked) {
      clearKioskClientState("セッションがロックされました。再度利用者を選択して4桁PINを入力してください。");
      return true;
    }
    return false;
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
      const data = (await res.json()) as { error?: string; locked?: boolean };
      if (handleLockedResponse(res, data)) return;
      if (!res.ok) throw new Error(data.error || "保存に失敗しました");
      const effectiveUserId = isKiosk ? activeMember?.id ?? me.id : me.id;
      setTodayEntry(prev => ({
        user_id: effectiveUserId,
        date: todayKey,
        planned: prev?.planned ?? 0,
        attended: prev?.attended ?? "unset",
        health: prev?.health ?? "",
        health_score: modalDraft.healthScore,
        symptom_category: modalDraft.symptomCategory,
        symptom_detail: modalDraft.symptomDetail,
        wants_interview: modalDraft.wantsInterview ? 1 : 0,
        health_source: isKiosk ? "kiosk" : "personal",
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
      const data = (await res.json()) as { error?: string; locked?: boolean };
      if (handleLockedResponse(res, data)) return;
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
      const data = (await res.json()) as { error?: string; locked?: boolean };
      if (handleLockedResponse(res, data)) return;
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
      const data = (await res.json()) as { error?: string; locked?: boolean };
      if (handleLockedResponse(res, data)) return;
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

  const targetName = isKiosk
    ? activeMember?.name || "未選択"
    : users.find(u => u.id === target)?.name || me.name;
  const plannedCount = entries.filter(e => e.planned).length;
  const showFloatingHealthButton = isKiosk ? !kioskLocked && activeMember !== null : true;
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
            <span className="avatar">{(isKiosk && activeMember ? activeMember.name : me.name).slice(0, 1).toUpperCase()}</span>
            <span className="user-text">
              <b>{isKiosk && activeMember ? activeMember.name : me.name}</b>
              <small>{isKiosk ? (activeMember ? "共通端末・認証中" : "共通端末・ロック中") : roleLabel[me.role]}</small>
            </span>
          </span>
          {manager && (
            <a className="icon-button" href="/setting" aria-label="設定・体調管理">
              <Settings2 size={21} />
            </a>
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
            <h1>出席・体調カレンダー</h1>
            <p>
              {isKiosk
                ? "カレンダー中央の「利用者切り替え」から事前登録された氏名と4桁PINで記録を表示できます（3分間無操作で自動ロック）。"
                : "日付を選んで、通所予定やその日の様子を記録しましょう。"}
            </p>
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
              <div className={`calendar-top ${isKiosk ? "with-switcher" : ""}`}>
                <div>
                  <span className="section-label">CALENDAR</span>
                  <h2>{month.getFullYear()}年 {month.getMonth() + 1}月</h2>
                </div>
                {isKiosk && (
                  <div className="kiosk-switcher-group">
                    <button
                      type="button"
                      className={`kiosk-switch-btn ${activeMember ? "active" : ""}`}
                      onClick={openSwitcher}
                    >
                      <UserRound size={16} />
                      <span>{activeMember ? `${activeMember.name}（切り替え）` : "利用者を選択"}</span>
                    </button>
                    {!kioskLocked && activeMember && (
                      <button
                        type="button"
                        className="kiosk-lock-btn"
                        onClick={() => lockKiosk("ロックしました。次の利用者は「利用者を選択」を押してください。")}
                        aria-label="終了してロック"
                      >
                        <Lock size={15} /> 終了
                      </button>
                    )}
                  </div>
                )}
                <div className="month-actions">
                  <button onClick={prevMonth} aria-label="前の月"><ChevronLeft size={20} /></button>
                  <button
                    className="today-button"
                    onClick={() => {
                      setMonth(new Date(today.getFullYear(), today.getMonth(), 1));
                      setSelected(todayKey);
                    }}
                  >
                    今日
                  </button>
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

              {isKiosk && kioskLocked ? (
                <div className="kiosk-locked-panel">
                  <div className="kiosk-locked-icon">
                    <Lock size={30} />
                  </div>
                  <h3>利用者が選択されていません</h3>
                  <p>
                    プライバシー保護のため、他の利用者の記録は表示されません。<br />
                    職員が「利用者を選択」から次の利用者を選び、4桁PINで切り替えてください。
                  </p>
                  <p className="kiosk-locked-sub">※ 3分間操作がない場合は自動的にロックされます。</p>
                  <button type="button" className="save-button kiosk-unlock-cta" onClick={openSwitcher}>
                    <UserRound size={18} /> 利用者を選択する
                  </button>
                </div>
              ) : (
                <>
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
                </>
              )}
            </section>

            <section className="detail-card">
              <div className="detail-heading">
                <div className="heading-icon green"><HeartPulse size={21} /></div>
                <div><span className="section-label">DAILY RECORD</span><h2>{formatDate(selected)}</h2></div>
              </div>
              {isKiosk && kioskLocked ? (
                <div className="readonly-note">
                  利用者を選択して4桁PINを入力すると、ご自身の通所予定・体調の入力と確認ができます。
                </div>
              ) : (
                <>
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
                </>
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
      {isKiosk && (
        <KioskSwitcherModal
          open={switcherOpen}
          pinConfigured={kioskPinConfigured}
          members={kioskMembers}
          currentMemberId={activeMember?.id ?? null}
          onUnlocked={handleKioskUnlocked}
          onClose={() => setSwitcherOpen(false)}
        />
      )}
      <footer className="footer">上土出席体調管理アプリ <span>毎日の記録を大切に。</span></footer>
    </div>
  );
}
