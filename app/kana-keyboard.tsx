"use client";
import { useMemo } from "react";
import { X } from "lucide-react";
import { GOJUON_ROWS, getMemberInitialKana } from "@/lib/kana";

export type KanaKeyboardMember = {
  id: string;
  name: string;
  nameKana: string;
  hasTodayKioskHealth: boolean;
};

export function KanaKeyboardPanel({
  members,
  selectedUserId,
  selectedKana,
  hiraganaMode,
  onSelectKana,
  onSelectMember,
  onClose,
}: {
  members: KanaKeyboardMember[];
  selectedUserId: string;
  selectedKana: string;
  hiraganaMode: boolean;
  onSelectKana: (next: string) => void;
  onSelectMember: (userId: string) => void;
  onClose: () => void;
}) {
  const h = hiraganaMode;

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

  const displayMemberName = (member: KanaKeyboardMember) =>
    h && member.nameKana ? member.nameKana : member.name;

  return (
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
              onClick={() => onSelectKana("")}
            >
              {h ? "しぼりこみ かいじょ" : "絞り込み解除"}
            </button>
          )}
          <button
            type="button"
            className="kiosk-kana-close-btn"
            onClick={onClose}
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
                      onClick={() => onSelectKana(selectedKana === ch ? "" : ch)}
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
                  onClick={() => onSelectMember(member.id)}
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
  );
}
