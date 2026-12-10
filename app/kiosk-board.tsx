"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, CheckCircle2, HeartPulse, LogOut, Send, Trash2, Users, X } from "lucide-react";
import type { AppUser } from "./server";
import { HealthFormFields, emptyHealthDraft, type HealthDraft } from "./health-fields";
import { GOJUON_ROWS, getMemberInitialKana } from "@/lib/kana";

type KioskMember = {
  id: string;
  name: string;
  nameKana: string;
  preferHiragana: boolean;
  hasTodayKioskHealth: boolean;
};

const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
const hiraganaWeekdays = ["にち", "げつ", "か", "すい", "もく", "きん", "ど"];
const pad = (n: number) => String(n).padStart(2, "0");
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const formatDate = (s: string, hiraganaMode = false) => {
  const [y, m, d] = s.split("-").map(Number);
  const w = new Date(y, m - 1, d).getDay();
  return hiraganaMode
    ? `${y}ねん${m}がつ${d}にち（${hiraganaWeekdays[w]}）`
    : `${y}年${m}月${d}日（${weekdays[w]}）`;
};

const KANA_ROW_TABS = GOJUON_ROWS.map(row => {
  const chars = row.filter((c): c is string => Boolean(c));
  const first = chars[0] ?? "";
  return {
    key: first,
    label: `${first}行`,
    hiraganaLabel: first,
    chars,
  };
});

export default function KioskBoard({ initialUser, signOutPath }: { initialUser: AppUser; signOutPath: string }) {
  const [todayKey, setTodayKey] = useState(() => dateKey(new Date()));
  const [members, setMembers] = useState<KioskMember[]>([]);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [hiraganaMode, setHiraganaMode] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedRowKey, setSelectedRowKey] = useState("");
  const [draft, setDraft] = useState<HealthDraft>(emptyHealthDraft);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const h = hiraganaMode;

  const displayMemberName = useCallback(
    (member: { name: string; nameKana?: string }) => (h && member.nameKana ? member.nameKana : member.name),
    [h],
  );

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

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 4500);
    return () => clearTimeout(timer);
  }, [message]);

  useEffect(() => {
    if (!pickerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPickerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pickerOpen]);

  const selectedMember = members.find(m => m.id === selectedUserId) ?? null;

  const rowCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const tab of KANA_ROW_TABS) map.set(tab.key, 0);
    for (const member of members) {
      const initial = getMemberInitialKana(member);
      if (!initial) continue;
      const tab = KANA_ROW_TABS.find(t => t.chars.includes(initial));
      if (tab) map.set(tab.key, (map.get(tab.key) || 0) + 1);
    }
    return map;
  }, [members]);

  const filteredMembers = useMemo(() => {
    if (!selectedRowKey) return members;
    const tab = KANA_ROW_TABS.find(t => t.key === selectedRowKey);
    if (!tab) return members;
    return members.filter(member => tab.chars.includes(getMemberInitialKana(member)));
  }, [members, selectedRowKey]);

  const resetForNextPerson = useCallback((noticeMessage = "") => {
    const current = syncTodayKey();
    setSelectedUserId("");
    setHiraganaMode(false);
    setPickerOpen(false);
    setSelectedRowKey("");
    setDraft({ ...emptyHealthDraft });
    setMessage(noticeMessage);
    loadMembers(current).catch(() => {});
  }, [syncTodayKey, loadMembers]);

  function handleSelectMember(nextUserId: string) {
    syncTodayKey();
    setSelectedUserId(nextUserId);
    const nextMember = members.find(m => m.id === nextUserId);
    let modeNotice = "";
    if (nextMember && nextMember.preferHiragana !== hiraganaMode) {
      setHiraganaMode(nextMember.preferHiragana);
      modeNotice = nextMember.preferHiragana
        ? "ひらがなモードに きりかえました"
        : "漢字（かんじ）モードに切り替えました";
    }
    setPickerOpen(false);
    setSelectedRowKey("");
    setDraft({ ...emptyHealthDraft });
    if (modeNotice) setMessage(modeNotice);
  }

  function switchHiraganaMode(next: boolean) {
    setHiraganaMode(next);
    setMessage(next ? "ひらがなモードに きりかえました" : "漢字（かんじ）モードに切り替えました");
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
      if (!res.ok) throw new Error(data.error || (h ? "そうしんに しっぱいしました" : "送信に失敗しました"));
      const memberName = data.memberName || selectedMember?.name || "";
      const submittedName = h && selectedMember?.nameKana ? selectedMember.nameKana : memberName;
      const doneNotice = h
        ? `${submittedName}さんの たいちょうを そうしんしました。つぎの ひとが にゅうりょくできます。`
        : `${submittedName}さんの体調を送信しました。次の人がすぐに入力できます。`;
      resetForNextPerson(doneNotice);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(targetId: string, targetName: string) {
    const confirmText = h
      ? `${targetName}さんの きょうの たいちょうきろくを さくじょしますか？`
      : `${targetName}さんの本日の体調記録を削除しますか？`;
    if (!confirm(confirmText)) return;
    const currentDate = syncTodayKey();
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch(
        `/api/kiosk/health?userId=${encodeURIComponent(targetId)}&date=${currentDate}`,
        { method: "DELETE" },
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || (h ? "さくじょに しっぱいしました" : "削除に失敗しました"));
      resetForNextPerson(
        h
          ? `${targetName}さんの きょうの たいちょうきろくを さくじょしました`
          : `${targetName}さんの本日の体調記録を削除しました`,
      );
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app-shell kiosk-v2-shell">
      <header className="topbar kiosk-v2-topbar">
        <div className="brand">
          <div className="brand-mark"><CalendarDays size={22} /></div>
          <div>
            <strong>{h ? "asobe たいちょうチェックイン" : "asobe 体調チェックイン"}</strong>
            <small>{formatDate(todayKey, h)}</small>
          </div>
        </div>
        <div className="header-actions">
          <div className="kiosk-mode-toggle kiosk-v2-mode-toggle" role="group" aria-label={h ? "ひょうじモード" : "表示モード"}>
            <button type="button" className={`kiosk-mode-btn ${h ? "active" : ""}`} aria-pressed={h} onClick={() => switchHiraganaMode(true)}>
              ひらがな
            </button>
            <button type="button" className={`kiosk-mode-btn ${!h ? "active" : ""}`} aria-pressed={!h} onClick={() => switchHiraganaMode(false)}>
              漢字（かんじ）
            </button>
          </div>
          <span className="user-chip kiosk-v2-user-chip">
            <span className="avatar">{h ? "き" : initialUser.name.slice(0, 1).toUpperCase()}</span>
            <span className="user-text">
              <b>{h ? "きょうつうたんまつ" : initialUser.name}</b>
            </span>
          </span>
          <a className="icon-button" href={signOutPath} target="_top" aria-label="ログアウト">
            <LogOut size={20} />
          </a>
        </div>
      </header>

      <main className="main kiosk-main kiosk-v2-main">
        {message && (
          <div className="notice kiosk-v2-notice" role="status">
            <CheckCircle2 size={20} />
            <span>{message}</span>
            <button onClick={() => setMessage("")} aria-label={h ? "とじる" : "閉じる"}><X size={18} /></button>
          </div>
        )}

        <section className="detail-card kiosk-card kiosk-v2-card">
          <div className="kiosk-v2-name-section">
            <div className="kiosk-v2-section-head">
              <span className="kiosk-v2-step-badge">1</span>
              <span className="kiosk-v2-label">{h ? "なまえを えらぶ" : "名前を選ぶ"}</span>
              {selectedMember?.hasTodayKioskHealth && (
                <span className="kiosk-v2-overwrite-badge">
                  {h ? "きょう にゅうりょくずみ（うわがき）" : "本日入力済み（上書き）"}
                </span>
              )}
            </div>

            <div className="kiosk-v2-name-row">
              <button
                type="button"
                className={`kiosk-v2-name-btn ${selectedMember ? "selected" : ""}`}
                onClick={() => setPickerOpen(true)}
                disabled={busy}
                aria-haspopup="dialog"
                aria-expanded={pickerOpen}
              >
                <Users size={24} strokeWidth={2.4} />
                {selectedMember ? (
                  <span className="kiosk-v2-name-btn-text">
                    <span className="kiosk-v2-name-main">
                      <b>{displayMemberName(selectedMember)}</b>
                      {selectedMember.nameKana && selectedMember.nameKana !== selectedMember.name && (
                        <small className="kiosk-v2-name-kana">
                          （{h ? selectedMember.name : selectedMember.nameKana}）
                        </small>
                      )}
                    </span>
                    <span className="kiosk-v2-change-pill">{h ? "かえる" : "変更する"}</span>
                  </span>
                ) : (
                  <span className="kiosk-v2-name-btn-placeholder">
                    {h ? "なまえを えらぶ" : "名前を選ぶ"}
                  </span>
                )}
              </button>

              {selectedMember?.hasTodayKioskHealth && (
                <button
                  type="button"
                  className="kiosk-v2-delete-btn"
                  disabled={busy}
                  onClick={() => handleDelete(selectedMember.id, displayMemberName(selectedMember))}
                  title={h ? "きょうの にゅうりょくを さくじょ" : "本日の入力を削除"}
                >
                  <Trash2 size={18} />
                  <span>{h ? "さくじょ" : "削除"}</span>
                </button>
              )}
            </div>

            {members.length === 0 && (
              <p className="kiosk-empty-hint">
                {h
                  ? "りようしゃが まだ とうろくされていません。しょくいん・かんりしゃが /setting から とうろくしてください。"
                  : "利用者がまだ登録されていません。職員・管理者が /setting から利用者を登録してください。"}
              </p>
            )}
          </div>

          <div className={`kiosk-v2-health-section ${!selectedUserId ? "locked" : ""}`}>
            <div className="kiosk-v2-section-head">
              <span className="kiosk-v2-step-badge">2</span>
              <span className="kiosk-v2-label">
                <HeartPulse size={18} /> {h ? "きょうの たいちょうを えらぶ" : "今日の体調を選ぶ"}
              </span>
            </div>
            <HealthFormFields
              value={draft}
              onChange={setDraft}
              disabled={busy || !selectedUserId}
              allowClearScore={false}
              idPrefix="kiosk-health"
              hiraganaMode={h}
              kioskMode
            />
          </div>

          <div className="kiosk-v2-submit-bar">
            <button
              type="button"
              className="save-button kiosk-v2-submit-btn"
              onClick={handleSubmit}
              disabled={busy || !selectedUserId || draft.healthScore == null}
            >
              <Send size={22} strokeWidth={2.4} />
              <span>
                {busy
                  ? h
                    ? "そうしんちゅう…"
                    : "送信中…"
                  : selectedMember?.hasTodayKioskHealth
                    ? h
                      ? "うわがき そうしんして つぎの ひとへ"
                      : "上書き送信して次の人へ"
                    : h
                      ? "そうしんして つぎの ひとへ"
                      : "送信して次の人へ"}
              </span>
            </button>
          </div>
        </section>
      </main>

      {pickerOpen && (
        <div
          className="kiosk-picker-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={h ? "なまえを えらぶ" : "名前を選ぶ"}
          onClick={e => {
            if (e.target === e.currentTarget) setPickerOpen(false);
          }}
        >
          <div className="kiosk-picker-modal">
            <div className="kiosk-picker-header">
              <div className="kiosk-picker-title">
                <Users size={24} />
                <h2>{h ? "なまえを えらんで タップしてください" : "名前を選んでタップしてください"}</h2>
              </div>
              <button
                type="button"
                className="kiosk-picker-close"
                onClick={() => setPickerOpen(false)}
                aria-label={h ? "とじる" : "閉じる"}
              >
                <X size={22} />
                <span>{h ? "とじる" : "閉じる"}</span>
              </button>
            </div>

            <div className="kiosk-picker-tabs" role="tablist" aria-label={h ? "50おん しぼりこみ" : "50音絞り込み"}>
              <button
                type="button"
                role="tab"
                aria-selected={selectedRowKey === ""}
                className={`kiosk-picker-tab ${selectedRowKey === "" ? "active" : ""}`}
                onClick={() => setSelectedRowKey("")}
              >
                <span>{h ? "すべて" : "すべて"}</span>
                <small>{members.length}</small>
              </button>
              {KANA_ROW_TABS.map(tab => {
                const count = rowCountMap.get(tab.key) || 0;
                const active = selectedRowKey === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    disabled={count === 0}
                    className={`kiosk-picker-tab ${active ? "active" : ""} ${count === 0 ? "empty" : ""}`}
                    onClick={() => setSelectedRowKey(active ? "" : tab.key)}
                  >
                    <span>{h ? tab.hiraganaLabel : tab.label}</span>
                    {count > 0 && <small>{count}</small>}
                  </button>
                );
              })}
            </div>

            <div className="kiosk-picker-body">
              {filteredMembers.length === 0 ? (
                <p className="kiosk-picker-empty">
                  {h ? "がいとうする なまえが みつかりませんでした。" : "該当する名前が見つかりませんでした。"}
                </p>
              ) : (
                <div className="kiosk-picker-grid">
                  {filteredMembers.map(member => {
                    const isSelected = selectedUserId === member.id;
                    return (
                      <button
                        key={member.id}
                        type="button"
                        className={`kiosk-picker-item ${isSelected ? "selected" : ""}`}
                        onClick={() => handleSelectMember(member.id)}
                      >
                        <span className="kiosk-picker-item-name">
                          <b>{displayMemberName(member)}</b>
                          {member.nameKana && member.nameKana !== member.name && (
                            <small>{h ? member.name : member.nameKana}</small>
                          )}
                        </span>
                        {member.hasTodayKioskHealth && (
                          <span className="kiosk-picker-done-badge">
                            {h ? "にゅうりょくずみ" : "入力済み"}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
