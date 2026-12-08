"use client";
import { useEffect, useState } from "react";
import type { AppUser } from "../server";

const LOCATION_SHORT_LABELS: Record<string, string> = {
  agetsuchi: "上土",
  nomizo: "野溝",
};

const roleLabel: Record<string, string> = {
  admin: "管理者",
  staff: "職員",
  participant: "利用者",
  kiosk: "共通アカウント",
};

export function SettingUserRow({
  user,
  me,
  busy,
  onSave,
  onDelete,
}: {
  user: AppUser;
  me: AppUser;
  busy: boolean;
  onSave: (u: AppUser, n: string, k: string, ph: boolean, loc: string, r: string) => void;
  onDelete: (u: AppUser) => void;
}) {
  const [name, setName] = useState(user.name);
  const [nameKana, setNameKana] = useState(user.name_kana || "");
  const [preferHiragana, setPreferHiragana] = useState(user.prefer_hiragana === 1);
  const [location, setLocation] = useState(user.location || "");
  const [role, setRole] = useState<AppUser["role"]>(user.role);

  useEffect(() => {
    setName(user.name);
    setNameKana(user.name_kana || "");
    setPreferHiragana(user.prefer_hiragana === 1);
    setLocation(user.location || "");
    setRole(user.role);
  }, [user.name, user.name_kana, user.prefer_hiragana, user.location, user.role]);

  const isSelf = me.id === user.id;
  // 管理者: 自分以外の全ロール変更可 / 職員: 自分以外かつ admin/staff/kiosk 以外（participant）を staff へ昇格可
  const canEditRole =
    !isSelf && (me.role === "admin" || (me.role === "staff" && user.role === "participant"));
  const unchanged =
    name === user.name &&
    nameKana.trim() === (user.name_kana || "") &&
    preferHiragana === (user.prefer_hiragana === 1) &&
    location === (user.location || "") &&
    role === user.role;

  return (
    <div className="user-row">
      <div className="user-row-top">
        <span className="avatar large">{user.name.slice(0, 1).toUpperCase()}</span>
        <div className="user-identity">
          <b>
            {user.name}{isSelf ? "（自分）" : ""}
            {user.name_kana ? <em className="user-kana-tag">{user.name_kana}</em> : null}
            {user.location && LOCATION_SHORT_LABELS[user.location] ? (
              <em className={`user-location-tag ${user.location}`}>{LOCATION_SHORT_LABELS[user.location]}</em>
            ) : null}
            {user.prefer_hiragana === 1 ? <em className="user-hiragana-tag">ひらがな標準</em> : null}
          </b>
          <span>{user.email || "名簿登録（メールなし）"}</span>
          <small>ID: {user.id}</small>
        </div>
        <span className="role-badge">{roleLabel[user.role] || user.role}</span>
      </div>
      <div className="user-row-edit user-row-edit-location">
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
          拠点
          <select value={location} onChange={e => setLocation(e.target.value)} disabled={busy}>
            <option value="">未設定</option>
            <option value="agetsuchi">上土（あげつち）</option>
            <option value="nomizo">野溝（のみぞ）</option>
          </select>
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
          onClick={() => onSave(user, name, nameKana, preferHiragana, location, role)}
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
