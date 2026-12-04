"use client";
import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, ClipboardList, Pencil, Settings, Trash2, Users, X } from "lucide-react";
import type { AppUser, Attendance, HealthAlert } from "./server";
import { healthScoreToLabel, isUnhealthyScore } from "@/lib/health";

const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
const pad = (n: number) => String(n).padStart(2, "0");
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const readable = (key: string) => { const [y, m, d] = key.split("-").map(Number); return `${m}月${d}日（${weekdays[new Date(y, m - 1, d).getDay()]}）`; };
const statusLabel = (item: Attendance) => item.attended === "yes" ? "出席" : item.attended === "no" ? "欠席" : "予定";

type Props = {
  me: AppUser; users: AppUser[]; attendance: Attendance[]; healthAlerts: HealthAlert[];
  month: Date; selected: string; busy: boolean;
  onMonth: (month: Date) => void; onSelected: (date: string) => void;
  onRefresh: () => Promise<void>; onMessage: (message: string) => void;
  onMyRecord: () => void;
};

export default function ManagerBoard({ me, users, attendance, healthAlerts, month, selected, busy, onMonth, onSelected, onRefresh, onMessage, onMyRecord }: Props) {
  const [bulk, setBulk] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [personMode, setPersonMode] = useState<"registered" | "guest">("registered");
  const [userId, setUserId] = useState("");
  const [guestName, setGuestName] = useState("");
  const [guestId, setGuestId] = useState("");
  const [planned, setPlanned] = useState(true);
  const [attended, setAttended] = useState("unset");
  const [saving, setSaving] = useState(false);
  const dates = bulk ? [...picked].sort() : [selected];
  const monthKey = `${month.getFullYear()}-${pad(month.getMonth() + 1)}`;
  const currentMonth = new Date().getFullYear() === month.getFullYear() && new Date().getMonth() === month.getMonth();
  const calendar = useMemo(() => {
    const first = month.getDay();
    const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return Array.from({ length: Math.ceil((first + days) / 7) * 7 }, (_, i) => {
      const n = i - first + 1;
      return n >= 1 && n <= days ? n : null;
    });
  }, [month]);
  useEffect(() => { setPicked([]); setGuestId(""); }, [monthKey]);
  useEffect(() => { if (!userId && users.length) setUserId(users.find(u => u.role === "participant")?.id || users[0].id); }, [users, userId]);
  const selectedRows = attendance.filter(item => item.date === selected);
  const selectedHealthRecords = healthAlerts.filter(item => item.date === selected);
  const selectedHealthByUser = useMemo(() => {
    const map = new Map<string, HealthAlert>();
    for (const item of selectedHealthRecords) map.set(item.user_id, item);
    return map;
  }, [selectedHealthRecords]);
  const selectedHealthUserList = useMemo(() => {
    return [...users]
      .map(user => ({ user, record: selectedHealthByUser.get(user.id) ?? null }))
      .sort((a, b) => {
        const rank = (r: HealthAlert | null) => {
          if (!r) return 4;
          if (isUnhealthyScore(r.health_score)) return 1;
          if (r.wants_interview === 1) return 2;
          return 3;
        };
        return (
          rank(a.record) - rank(b.record) ||
          (a.record?.health_score ?? 99) - (b.record?.health_score ?? 99) ||
          a.user.name.localeCompare(b.user.name)
        );
      });
  }, [users, selectedHealthByUser]);
  const selectedUnhealthyCount = selectedHealthRecords.filter(r => isUnhealthyScore(r.health_score)).length;
  const selectedInterviewCount = selectedHealthRecords.filter(r => r.wants_interview === 1).length;
  const isSelectedToday = selected === keyOf(new Date());
  const totalPlanned = attendance.filter(item => item.planned).length;
  const selectDate = (date: string) => {
    onSelected(date);
    if (bulk) setPicked(value => value.includes(date) ? value.filter(d => d !== date) : [...value, date]);
    else setGuestId("");
  };
  const changeMonth = (delta: number) => {
    const next = new Date(month.getFullYear(), month.getMonth() + delta, 1);
    onMonth(next); onSelected(keyOf(next));
  };
  const edit = (item: Attendance) => {
    setBulk(false); setPicked([]); onSelected(item.date);
    setPlanned(!!item.planned); setAttended(item.attended);
    if (item.guest) { setPersonMode("guest"); setGuestName(item.name); setGuestId(item.id); }
    else { setPersonMode("registered"); setUserId(item.user_id || ""); setGuestId(""); }
    document.getElementById("attendance-editor")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };
  const mutate = async (method: "PUT" | "DELETE", override?: { dates: string[]; userId?: string; guestName?: string; guestId?: string; planned?: boolean; attended?: string }) => {
    const payload = override || { dates, ...(personMode === "registered" ? { userId } : { guestName: guestName.trim(), ...(guestId ? { guestId } : {}) }), planned, attended };
    if (!payload.dates.length) { onMessage("日付を選択してください"); return; }
    if (!payload.userId && !payload.guestName && !payload.guestId) { onMessage("利用者または名前を入力してください"); return; }
    if (method === "DELETE" && !confirm(`${payload.dates.length}日分の勤怠を削除しますか？`)) return;
    setSaving(true); onMessage("");
    try {
      const res = await fetch("/api/attendance", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await res.json() as { error?: string };
      if (!res.ok) throw new Error(data.error || "更新に失敗しました");
      await onRefresh();
      setGuestId("");
      onMessage(method === "PUT" ? `${payload.dates.length}日分の勤怠を保存しました` : "勤怠を削除しました");
    } catch (error) { onMessage((error as Error).message); }
    finally { setSaving(false); }
  };
  return <div className="content-grid manager-grid">
    <section className="calendar-card manager-calendar">
      <div className="calendar-top"><div><span className="section-label">CALENDAR</span><h2>{month.getFullYear()}年 {month.getMonth() + 1}月</h2></div><div className="month-actions"><button onClick={() => changeMonth(-1)} aria-label="前の月"><ChevronLeft size={20} /></button><button className="today-button" onClick={() => { const now = new Date(); onMonth(new Date(now.getFullYear(), now.getMonth(), 1)); onSelected(keyOf(now)); setPicked([]); }}>今日</button><button onClick={() => changeMonth(1)} aria-label="次の月"><ChevronRight size={20} /></button></div></div>
      <div className="manager-toolbar"><span className="all-users-label"><Users size={18} /> 全利用者の勤怠</span><div className="manager-toolbar-actions"><button className={bulk ? "mode-button active" : "mode-button"} onClick={() => { setBulk(!bulk); setPicked([]); setGuestId(""); }}><CalendarDays size={16} /> 予定記入 {bulk ? "中" : ""}</button>{bulk && <button type="button" className="mode-button mode-close-bulk" onClick={() => { setBulk(false); setPicked([]); setGuestId(""); }}><X size={15} /> 記入を閉じる</button>}{me.role !== "staff" && <button className="mode-button" onClick={onMyRecord}>自分の記録確認</button>}<span className="setting-btn-wrap"><span className="setting-always-tooltip" aria-hidden="true">権限変更もこちらから</span><a className="mode-button mode-link" href="/setting"><Settings size={15} /> 利用者登録・設定</a></span></div></div>
      {!bulk && (
        <details className="daily-health-collapsible">
          <summary className="daily-health-summary">
            <span className="daily-health-summary-title">
              {isSelectedToday ? "本日の全利用者 体調・面談希望" : `${readable(selected)}の全利用者 体調・面談希望`}
            </span>
            <span className="daily-health-summary-meta">
              <span>記録 {selectedHealthRecords.length}/{users.length}名</span>
              {selectedUnhealthyCount > 0 && <span className="summary-chip warn">⚠️ {selectedUnhealthyCount}</span>}
              {selectedInterviewCount > 0 && <span className="summary-chip interview">💬 {selectedInterviewCount}</span>}
            </span>
          </summary>
          <div className="daily-health-list">
            {selectedHealthUserList.map(({ user, record }) => (
              <div
                key={user.id}
                className={`daily-health-row ${record && isUnhealthyScore(record.health_score) ? "unhealthy" : record ? "healthy" : "empty"}`}
              >
                <div className="popover-alert-head">
                  <b>{user.name}</b>
                  <div className="popover-alert-badges">
                    {record?.health_score != null ? (
                      <span className={`score-pill ${isUnhealthyScore(record.health_score) ? "unhealthy" : "good"}`}>
                        {record.health_score}/5 {healthScoreToLabel(record.health_score)}
                      </span>
                    ) : (
                      <span className="score-pill unset">未入力</span>
                    )}
                    {record?.wants_interview === 1 && <span className="interview-pill">面談希望</span>}
                  </div>
                </div>
                {record?.symptom_category && (
                  <div className="popover-alert-category">原因・症状: {record.symptom_category}</div>
                )}
                {record?.symptom_detail && (
                  <p className="popover-alert-detail">{record.symptom_detail}</p>
                )}
              </div>
            ))}
          </div>
        </details>
      )}
      {bulk && <p className="bulk-hint">登録する日付をカレンダーで複数選択してください。もう一度押すと選択を解除できます。</p>}
      <div className="weekday-row">{weekdays.map((day, i) => <span key={i}>{day}</span>)}</div>
      <div className="calendar-grid manager-calendar-grid">{calendar.map((day, i) => {
        if (!day) return <div className="day blank" key={i} />;
        const date = `${monthKey}-${pad(day)}`;
        const rows = attendance.filter(item => item.date === date);
        const dayAlerts = healthAlerts.filter(alert => alert.date === date);
        const unhealthyAlerts = dayAlerts.filter(alert => isUnhealthyScore(alert.health_score));
        const healthyAlerts = dayAlerts.filter(alert => !isUnhealthyScore(alert.health_score) && alert.health_score != null);
        const interviewAlerts = dayAlerts.filter(alert => alert.wants_interview === 1);
        const hasInterview = interviewAlerts.length > 0;
        const active = bulk ? picked.includes(date) : selected === date;
        return <div className={`manager-day ${active ? "selected" : ""} ${currentMonth && new Date().getDate() === day ? "today" : ""} ${unhealthyAlerts.length > 0 ? "has-alert" : ""}`} key={i}>
          <button
            className="manager-day-button"
            onClick={() => selectDate(date)}
            aria-label={`${readable(date)}、勤怠${rows.length}名${unhealthyAlerts.length > 0 ? `、体調不良${unhealthyAlerts.length}名` : ""}${healthyAlerts.length > 0 ? `、体調記録${healthyAlerts.length}名` : ""}${hasInterview ? `、面談希望${interviewAlerts.length}名` : ""}`}
            aria-pressed={active}
          >
            <span className="manager-day-num">{day}</span>
            {bulk && <i className="pick-indicator">{active ? "✓" : ""}</i>}
          </button>
          {(unhealthyAlerts.length > 0 || healthyAlerts.length > 0 || hasInterview) && (
            <div className="manager-day-badges">
              {unhealthyAlerts.length > 0 && (
                <span className="manager-alert-badge" aria-label={`体調不良 ${unhealthyAlerts.length}名`}>
                  ⚠️{unhealthyAlerts.length > 1 && <small className="badge-count">{unhealthyAlerts.length}</small>}
                </span>
              )}
              {healthyAlerts.length > 0 && (
                <span className="manager-info-badge" aria-label={`体調記録あり ${healthyAlerts.length}名`}>
                  ?
                </span>
              )}
              {hasInterview && (
                <span className="manager-interview-badge" aria-label={`面談希望 ${interviewAlerts.length}名`}>
                  💬
                </span>
              )}
            </div>
          )}
          <div className="day-name-scroll" aria-label={`${readable(date)}の勤怠`}>{rows.map(item => <span className={`day-name ${item.attended === "yes" ? "attended" : item.attended === "no" ? "absent" : ""}`} key={item.guest ? item.id : item.user_id}><i />{item.name}</span>)}</div>
          {(rows.length > 0 || dayAlerts.length > 0) && (
            <div className="day-popover" role="group" aria-label={`${readable(date)}の詳細`}>
              {interviewAlerts.length > 0 && (
                <div className="popover-interview">
                  <strong className="popover-interview-title">💬 面談希望（{interviewAlerts.length}名）</strong>
                  <div className="popover-alert-list">
                    {interviewAlerts.map(alert => (
                      <div className="popover-interview-card" key={`interview-${alert.user_id}`}>
                        <div className="popover-alert-head">
                          <b>{alert.name}</b>
                          <div className="popover-alert-badges">
                            {alert.health_score != null && (
                              <span className={`score-pill ${isUnhealthyScore(alert.health_score) ? "unhealthy" : "good"}`}>
                                {alert.health_score}/5 {healthScoreToLabel(alert.health_score)}
                              </span>
                            )}
                            <span className="interview-pill">面談希望</span>
                          </div>
                        </div>
                        {alert.symptom_category && <div className="popover-alert-category">原因・症状: {alert.symptom_category}</div>}
                        {alert.symptom_detail && <p className="popover-alert-detail">{alert.symptom_detail}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {unhealthyAlerts.length > 0 && (
                <div className="popover-alerts">
                  <strong className="popover-alerts-title">⚠️ 体調不良（{unhealthyAlerts.length}名）</strong>
                  <div className="popover-alert-list">
                    {unhealthyAlerts.map(alert => (
                      <div className="popover-alert-card" key={alert.user_id}>
                        <div className="popover-alert-head">
                          <b>{alert.name}</b>
                          <div className="popover-alert-badges">
                            {alert.health_score != null && (
                              <span className="score-pill unhealthy">
                                {alert.health_score}/5 {healthScoreToLabel(alert.health_score)}
                              </span>
                            )}
                            {alert.wants_interview === 1 && <span className="interview-pill">面談希望</span>}
                          </div>
                        </div>
                        {alert.symptom_category && <div className="popover-alert-category">原因・症状: {alert.symptom_category}</div>}
                        {alert.symptom_detail && <p className="popover-alert-detail">{alert.symptom_detail}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {healthyAlerts.length > 0 && (
                <div className="popover-healthy">
                  <strong className="popover-healthy-title">? 体調記録（{healthyAlerts.length}名）</strong>
                  <div className="popover-alert-list">
                    {healthyAlerts.map(alert => (
                      <div className="popover-healthy-card" key={alert.user_id}>
                        <div className="popover-alert-head">
                          <b>{alert.name}</b>
                          <div className="popover-alert-badges">
                            {alert.health_score != null && (
                              <span className="score-pill good">
                                {alert.health_score}/5 {healthScoreToLabel(alert.health_score)}
                              </span>
                            )}
                            {alert.wants_interview === 1 && <span className="interview-pill">面談希望</span>}
                          </div>
                        </div>
                        {alert.symptom_detail && <p className="popover-alert-detail">{alert.symptom_detail}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {rows.length > 0 && (
                <div className={dayAlerts.length > 0 ? "popover-attendance-section" : ""}>
                  <strong>{readable(date)}の勤怠</strong>
                  <div className="popover-list">{rows.map(item => <PopoverRow key={item.guest ? item.id : item.user_id} item={item} disabled={busy || saving} onEdit={() => edit(item)} onDelete={() => mutate("DELETE", { dates: [date], ...(item.guest ? { guestId: item.id, guestName: item.name } : { userId: item.user_id || "" }) })} onStatus={status => mutate("PUT", { dates: [date], ...(item.guest ? { guestId: item.id, guestName: item.name } : { userId: item.user_id || "" }), planned: item.planned === 1, attended: status })} />)}</div>
                </div>
              )}
            </div>
          )}
        </div>;
      })}</div>
      <div className="calendar-legend"><span><i className="plan-dot" /> 通所予定</span><span><i className="attend-dot" /> 出席済み</span><span><i className="absence-dot" /> 欠席</span><span>⚠️ 体調不良</span><span>? 体調記録</span><span>💬 面談希望</span></div>
      <div className="month-summary"><ClipboardList size={19} /><span>今月の通所予定（延べ人数）</span><strong>{totalPlanned}名</strong></div>
    </section>
    <section className="detail-card manager-editor" id="attendance-editor">
      <div className="detail-heading"><div className="heading-icon green"><CalendarDays size={21} /></div><div><span className="section-label">ATTENDANCE EDITOR</span><h2>{bulk ? "勤怠の一括編集" : "勤怠を登録・編集"}</h2></div></div>
      <div className="selected-date-box"><b>{bulk ? `${dates.length}日選択中` : readable(selected)}</b>{bulk && dates.length > 0 && <div className="selected-date-list">{dates.map(date => <span key={date}>{readable(date)}</span>)}</div>}</div>
      <div className="form-block"><label>対象者</label><div className="segmented two"><button className={personMode === "registered" ? "chosen" : ""} onClick={() => { setPersonMode("registered"); setGuestId(""); }}>登録利用者</button><button className={personMode === "guest" ? "chosen" : ""} onClick={() => { setPersonMode("guest"); setGuestId(""); }}>未登録者</button></div></div>
      {personMode === "registered" ? <div className="form-block"><label htmlFor="manager-user">利用者を選択</label><select id="manager-user" value={userId} onChange={e => setUserId(e.target.value)}>{users.map(user => <option key={user.id} value={user.id}>{user.name}</option>)}</select></div> : <div className="form-block"><label htmlFor="guest-name">名前を入力</label><input className="text-input" id="guest-name" value={guestName} maxLength={80} placeholder="例：山田 太郎" onChange={e => setGuestName(e.target.value)} /></div>}
      <div className="form-block"><label>通所予定</label><div className="segmented two"><button className={planned ? "chosen" : ""} onClick={() => setPlanned(true)}>通所する</button><button className={!planned ? "chosen" : ""} onClick={() => setPlanned(false)}>予定なし</button></div></div>
      <div className="form-block"><label htmlFor="manager-attended">出席状況</label><select id="manager-attended" value={attended} onChange={e => setAttended(e.target.value)}><option value="unset">未報告</option><option value="yes">出席した</option><option value="no">欠席した</option></select></div>
      <div className="form-actions"><button className="save-button" disabled={busy || saving || dates.length === 0} onClick={() => mutate("PUT")}>{saving ? "処理中…" : bulk ? "選択した日付に一括保存" : "この日の勤怠を保存"}</button><button className="delete-button" disabled={busy || saving || dates.length === 0} onClick={() => mutate("DELETE")}>対象者の勤怠を削除</button></div>
      {!bulk && selectedRows.length > 0 && <div className="selected-attendance"><h3>この日の登録 {selectedRows.length}名</h3>{selectedRows.map(item => <button key={item.guest ? item.id : item.user_id} onClick={() => edit(item)}><span>{item.name}</span><small>{statusLabel(item)}</small><Pencil size={15} /></button>)}</div>}
    </section>
  </div>;
}

function PopoverRow({ item, disabled, onEdit, onDelete, onStatus }: { item: Attendance; disabled: boolean; onEdit: () => void; onDelete: () => void; onStatus: (status: string) => void }) {
  const [status, setStatus] = useState(item.attended);
  useEffect(() => setStatus(item.attended), [item.attended]);
  return <div className="popover-row"><div className="popover-person"><b>{item.name}</b><small>{item.guest ? "未登録" : "登録利用者"} · {statusLabel(item)}</small></div><div className="popover-actions"><select aria-label={`${item.name}の出席状況`} value={status} onChange={e => setStatus(e.target.value)} disabled={disabled}><option value="unset">予定</option><option value="yes">出席</option><option value="no">欠席</option></select><button onClick={() => onStatus(status)} disabled={disabled || status === item.attended}>保存</button><button title="編集" aria-label={`${item.name}を編集`} onClick={onEdit} disabled={disabled}><Pencil size={15} /></button><button title="削除" aria-label={`${item.name}を削除`} onClick={onDelete} disabled={disabled}><Trash2 size={15} /></button></div></div>;
}
