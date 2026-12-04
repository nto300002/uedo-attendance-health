"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, CheckCircle2, HeartPulse, Keyboard, LogOut, Pencil, RotateCcw, Trash2, X } from "lucide-react";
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

type LastSubmission = {
  userId: string;
  memberName: string;
  memberNameKana: string;
  draft: HealthDraft;
};

const COMPLETE_AUTO_RESET_MS = 20_000;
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

export default function KioskBoard({ initialUser, signOutPath }: { initialUser: AppUser; signOutPath: string }) {
  const [todayKey, setTodayKey] = useState(() => dateKey(new Date()));
  const [members, setMembers] = useState<KioskMember[]>([]);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [hiraganaMode, setHiraganaMode] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [selectedKana, setSelectedKana] = useState("");
  const [draft, setDraft] = useState<HealthDraft>(emptyHealthDraft);
  const [lastSubmission, setLastSubmission] = useState<LastSubmission | null>(null);
  const [showComplete, setShowComplete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const h = hiraganaMode;

  const displayMemberName = useCallback(
    (member: { name: string; nameKana?: string }) => (h && member.nameKana ? member.nameKana : member.name),
    [h],
  );

  const displayMemberOptionLabel = useCallback(
    (member: { name: string; nameKana?: string }) => {
      const kana = (member.nameKana || "").trim();
      if (!kana || kana === member.name) return member.name;
      return h ? `${kana}（${member.name}）` : `${member.name}（${kana}）`;
    },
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

  const resetForNextPerson = useCallback(() => {
    const current = syncTodayKey();
    setSelectedUserId("");
    setHiraganaMode(false);
    setKeyboardOpen(false);
    setSelectedKana("");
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

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 4500);
    return () => clearTimeout(timer);
  }, [message]);

  const selectedMember = members.find(m => m.id === selectedUserId) ?? null;

  const kanaCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const member of members) {
      const initial = getMemberInitialKana(member);
      if (initial) map.set(initial, (map.get(initial) || 0) + 1);
    }
    return map;
  }, [members]);

  const kanaFilteredMembers = useMemo(() => {
    if (!selectedKana) return [];
    return members.filter(member => getMemberInitialKana(member) === selectedKana);
  }, [members, selectedKana]);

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
    setKeyboardOpen(false);
    setSelectedKana("");
    setDraft({ ...emptyHealthDraft });
    setLastSubmission(null);
    setShowComplete(false);
    setMessage(modeNotice);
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
      const memberNameKana = selectedMember?.nameKana || "";
      setLastSubmission({ userId: selectedUserId, memberName, memberNameKana, draft: { ...draft } });
      setShowComplete(true);
      await loadMembers(currentDate);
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
      await loadMembers(currentDate);
      resetForNextPerson();
      setMessage(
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

  function handleEditLastSubmission() {
    if (!lastSubmission) return;
    setSelectedUserId(lastSubmission.userId);
    setDraft({ ...lastSubmission.draft });
    setShowComplete(false);
  }

  const lastSubmissionDisplayName = lastSubmission
    ? h && lastSubmission.memberNameKana
      ? lastSubmission.memberNameKana
      : lastSubmission.memberName
    : "";

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark"><CalendarDays size={25} /></div>
          <div>
            <strong>{h ? "asobeしゅっせき・たいちょうかんり" : "asobe出席体調管理"}</strong>
            <small>{h ? "きょうつうたんまつ・きょうの たいちょうチェックイン" : "共通端末・本日の体調チェックイン"}</small>
          </div>
        </div>
        <div className="header-actions">
          <span className="user-chip">
            <span className="avatar">{h ? "き" : initialUser.name.slice(0, 1).toUpperCase()}</span>
            <span className="user-text">
              <b>{h ? "きょうつうたんまつ" : initialUser.name}</b>
              <small>{h ? "きょうつうアカウント" : "共通アカウント"}</small>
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
            <h1>{h ? "きょうの たいちょうを にゅうりょく" : "本日の体調を入力"}</h1>
            <p>
              {h
                ? `${formatDate(todayKey, true)} — なまえを えらんで たいちょうを そうしんしてください（ほかの ひとの ないようや カレンダーは ひょうじされません）。`
                : `${formatDate(todayKey, false)} — 氏名を選んで体調を送信してください（他の人の内容やカレンダーは表示されません）。`}
            </p>
          </div>
        </div>

        {message && (
          <div className="notice" role="status">
            {message}
            <button onClick={() => setMessage("")} aria-label={h ? "とじる" : "閉じる"}><X size={16} /></button>
          </div>
        )}

        <section className="detail-card kiosk-card">
          {showComplete && lastSubmission ? (
            <div className="kiosk-complete">
              <div className="kiosk-complete-icon">
                <CheckCircle2 size={44} />
              </div>
              <h2>
                {h
                  ? `${lastSubmissionDisplayName}さんの たいちょうを そうしんしました`
                  : `${lastSubmissionDisplayName}さんの体調を送信しました`}
              </h2>
              <p>
                {h
                  ? "きょうの きろくを ほぞんしました（20びょうごに じどうで しょきがめんへ もどります）。"
                  : "本日の記録を保存しました（20秒後に自動で初期画面へ戻ります）。"}
              </p>
              <div className="kiosk-complete-actions">
                <button type="button" className="save-button" onClick={resetForNextPerson} disabled={busy}>
                  <RotateCcw size={17} /> {h ? "つぎの ひとの にゅうりょくへ" : "次の人の入力へ"}
                </button>
                <div className="kiosk-complete-sub">
                  <button type="button" className="secondary-button" onClick={handleEditLastSubmission} disabled={busy}>
                    <Pencil size={15} /> {h ? "いまの にゅうりょくを しゅうせいする" : "今の入力を修正する"}
                  </button>
                  <button
                    type="button"
                    className="modal-delete-btn"
                    onClick={() => handleDelete(lastSubmission.userId, lastSubmissionDisplayName)}
                    disabled={busy}
                  >
                    <Trash2 size={15} /> {h ? "いまの にゅうりょくを さくじょする" : "今の入力を削除する"}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="detail-heading kiosk-heading-row">
                <div className="kiosk-heading-left">
                  <div className="heading-icon green"><HeartPulse size={21} /></div>
                  <div>
                    <span className="section-label">TODAY&apos;S HEALTH</span>
                    <h2>{formatDate(todayKey, h)}</h2>
                  </div>
                </div>
                <div className="kiosk-mode-toggle" role="group" aria-label={h ? "ひょうじモード" : "表示モード"}>
                  <button
                    type="button"
                    className={`kiosk-mode-btn ${h ? "active" : ""}`}
                    aria-pressed={h}
                    onClick={() => switchHiraganaMode(true)}
                  >
                    ひらがな
                  </button>
                  <button
                    type="button"
                    className={`kiosk-mode-btn ${!h ? "active" : ""}`}
                    aria-pressed={!h}
                    onClick={() => switchHiraganaMode(false)}
                  >
                    漢字（かんじ）
                  </button>
                </div>
              </div>

              <div className="form-block">
                <label htmlFor="kiosk-member-select">{h ? "なまえを えらぶ" : "氏名を選択"}</label>
                <div className="kiosk-name-selector-row">
                  <div className="kiosk-kbd-trigger-wrap">
                    <span className="kiosk-action-tooltip kbd" aria-hidden="true">
                      {h ? "50おんで しぼりこむ" : "50音で絞り込む"}
                    </span>
                    <button
                      type="button"
                      className={`kiosk-kbd-trigger ${keyboardOpen ? "active" : ""}`}
                      onClick={() => setKeyboardOpen(open => !open)}
                      disabled={busy}
                      aria-expanded={keyboardOpen}
                      aria-controls="kiosk-kana-panel"
                      aria-label={h ? "50おんキーボードで なまえを しぼりこむ" : "50音キーボードで氏名を絞り込む"}
                    >
                      <Keyboard size={23} />
                    </button>
                  </div>
                  <div className="kiosk-select-wrap">
                    <span className="kiosk-action-tooltip select" aria-hidden="true">
                      {h ? "タップして いちらんから えらぶ" : "タップして一覧から選ぶ"}
                    </span>
                    <select
                      id="kiosk-member-select"
                      value={selectedUserId}
                      onChange={e => handleSelectMember(e.target.value)}
                      disabled={busy}
                    >
                      <option value="">{h ? "なまえを えらんでください" : "氏名を選択してください"}</option>
                      {members.map(member => (
                        <option key={member.id} value={member.id}>
                          {displayMemberOptionLabel(member)}
                          {member.hasTodayKioskHealth ? (h ? "（きょう にゅうりょくずみ）" : "（本日入力済み）") : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {keyboardOpen && (
                  <div id="kiosk-kana-panel" className="kiosk-kana-panel" role="region" aria-label={h ? "50おんキーボード" : "50音キーボード"}>
                    <div className="kiosk-kana-header">
                      <div>
                        <strong>{h ? "みょうじの さいしょの もじを タップ" : "苗字の先頭文字をタップ"}</strong>
                        <span>{h ? "（れい：「あ」→ あきやま・あんどう など）" : "（例：「あ」→ 秋山・安藤など）"}</span>
                      </div>
                      <div className="kiosk-kana-header-actions">
                        {selectedKana && (
                          <button
                            type="button"
                            className="kiosk-kana-clear-btn"
                            onClick={() => setSelectedKana("")}
                          >
                            {h ? "しぼりこみ かいじょ" : "絞り込み解除"}
                          </button>
                        )}
                        <button
                          type="button"
                          className="kiosk-kana-close-btn"
                          onClick={() => setKeyboardOpen(false)}
                          aria-label={h ? "キーボードを とじる" : "キーボードを閉じる"}
                        >
                          <X size={16} /> {h ? "とじる" : "閉じる"}
                        </button>
                      </div>
                    </div>

                    <div className="kiosk-kana-groups">
                      {[GOJUON_ROWS.slice(0, 5), GOJUON_ROWS.slice(5)].map((group, groupIdx) => (
                        <div key={groupIdx} className="kiosk-kana-group">
                          {group.map((row, rowIdx) => (
                            <div key={rowIdx} className="kiosk-kana-row">
                              {row.map((ch, colIdx) => {
                                if (!ch) return <span key={colIdx} className="kiosk-kana-spacer" aria-hidden="true" />;
                                const count = kanaCountMap.get(ch) || 0;
                                const active = selectedKana === ch;
                                return (
                                  <button
                                    key={ch}
                                    type="button"
                                    className={`kiosk-kana-key ${active ? "active" : ""} ${count > 0 ? "has-match" : "empty"}`}
                                    onClick={() => setSelectedKana(prev => (prev === ch ? "" : ch))}
                                  >
                                    <span>{ch}</span>
                                    {count > 0 && <small>{count}</small>}
                                  </button>
                                );
                              })}
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>

                    {selectedKana && (
                      <div className="kiosk-kana-results">
                        <div className="kiosk-kana-results-title">
                          {h
                            ? `「${selectedKana}」から はじまる なまえ（${kanaFilteredMembers.length}めい）`
                            : `「${selectedKana}」から始まる氏名（${kanaFilteredMembers.length}名）`}
                        </div>
                        {kanaFilteredMembers.length === 0 ? (
                          <p className="kiosk-kana-no-match">
                            {h
                              ? `「${selectedKana}」から はじまる りようしゃは みつかりませんでした。`
                              : `「${selectedKana}」から始まる利用者は見つかりませんでした。`}
                          </p>
                        ) : (
                          <div className="kiosk-kana-member-list">
                            {kanaFilteredMembers.map(member => (
                              <button
                                key={member.id}
                                type="button"
                                className={`kiosk-kana-member-btn ${selectedUserId === member.id ? "selected" : ""}`}
                                onClick={() => handleSelectMember(member.id)}
                              >
                                <span className="kiosk-kana-member-name">
                                  <b>{displayMemberName(member)}</b>
                                  {member.nameKana && member.nameKana !== member.name && (
                                    <small>{h ? member.name : member.nameKana}</small>
                                  )}
                                </span>
                                {member.hasTodayKioskHealth && (
                                  <span className="kiosk-kana-done-pill">
                                    {h ? "きょう にゅうりょくずみ" : "本日入力済み"}
                                  </span>
                                )}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {members.length === 0 && (
                  <p className="kiosk-empty-hint">
                    {h
                      ? "りようしゃが まだ とうろくされていません。しょくいん・かんりしゃが /setting から とうろくしてください。"
                      : "利用者がまだ登録されていません。職員・管理者が /setting から利用者を登録してください。"}
                  </p>
                )}
                {selectedMember?.hasTodayKioskHealth && (
                  <p className="kiosk-overwrite-hint">
                    {h
                      ? "きょうは すでに にゅうりょくずみです。あたらしく そうしんすると さいしんの ないようで うわがきされます（プライバシーほごの ため いぜんの にゅうりょくないようは ひょうじされません）。"
                      : "本日はすでに入力済みです。新しく送信すると最新の内容で上書きされます（プライバシー保護のため以前の入力内容は表示されません）。"}
                  </p>
                )}
              </div>

              <HealthFormFields
                value={draft}
                onChange={setDraft}
                disabled={busy || !selectedUserId}
                allowClearScore={false}
                idPrefix="kiosk-health"
                hiraganaMode={h}
              />

              <div className="form-actions">
                <button
                  type="button"
                  className="save-button"
                  onClick={handleSubmit}
                  disabled={busy || !selectedUserId || draft.healthScore == null}
                >
                  {busy
                    ? h
                      ? "そうしんちゅう…"
                      : "送信中…"
                    : selectedMember?.hasTodayKioskHealth
                      ? h
                        ? "きょうの たいちょうを うわがきほぞんする"
                        : "本日の体調を上書き保存する"
                      : h
                        ? "きょうの たいちょうを そうしんする"
                        : "今日の体調を送信する"}
                </button>
                {selectedMember?.hasTodayKioskHealth && (
                  <button
                    type="button"
                    className="modal-delete-btn kiosk-delete-btn"
                    onClick={() => handleDelete(selectedMember.id, displayMemberName(selectedMember))}
                    disabled={busy}
                  >
                    <Trash2 size={15} />{" "}
                    {h
                      ? `${displayMemberName(selectedMember)}さんの きょうの にゅうりょくを さくじょする`
                      : `${displayMemberName(selectedMember)}さんの本日の入力を削除する`}
                  </button>
                )}
              </div>
            </>
          )}
        </section>
      </main>
      <footer className="footer">
        {h ? "asobeしゅっせき・たいちょうかんりアプリ" : "asobe出席体調管理アプリ"}{" "}
        <span>{h ? "まいにちの きろくを たいせつに。" : "毎日の記録を大切に。"}</span>
      </footer>
    </div>
  );
}
