import { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import {
  getCurrentDemoUser,
  getCurrentRole,
  isManager,
  resetDemoData,
  setCurrentRole,
  type AppUser,
  type Role,
} from "./lib/demo-store";
import Dashboard from "./components/dashboard";
import KioskBoard from "./components/kiosk-board";
import SettingClient from "./components/setting-client";

const ROLE_OPTIONS: { role: Role; label: string }[] = [
  { role: "staff", label: "職員" },
  { role: "admin", label: "管理者" },
  { role: "participant", label: "利用者" },
  { role: "kiosk", label: "共通アカウント" },
];

export default function App() {
  const [role, setRole] = useState<Role>(() => getCurrentRole());
  const [user, setUser] = useState<AppUser>(() => getCurrentDemoUser());
  const [page, setPage] = useState<"home" | "setting">(() =>
    window.location.hash === "#/setting" ? "setting" : "home",
  );
  const [settingDate, setSettingDate] = useState<string | undefined>(undefined);
  const [resetKey, setResetKey] = useState(0);

  useEffect(() => {
    const onHashChange = () => {
      setPage(window.location.hash === "#/setting" ? "setting" : "home");
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  function navigate(nextPage: "home" | "setting", date?: string) {
    if (nextPage === "setting") {
      setSettingDate(date);
    }
    window.location.hash = nextPage === "setting" ? "#/setting" : "#/";
    setPage(nextPage);
  }

  function handleRoleChange(nextRole: Role) {
    const nextUser = setCurrentRole(nextRole);
    setRole(nextRole);
    setUser(nextUser);
    if (nextRole !== "admin" && nextRole !== "staff") {
      navigate("home");
    }
  }

  function handleReset() {
    if (!confirm("デモデータ（ブラウザ保存分）を初期状態へ戻しますか？")) return;
    const nextUser = resetDemoData();
    setRole(nextUser.role);
    setUser(nextUser);
    navigate("home");
    setResetKey(k => k + 1);
  }

  const showSetting = page === "setting" && isManager(user);

  return (
    <>
      <div className="demo-banner" role="region" aria-label="デモ版コントロール">
        <div className="demo-banner-inner">
          <span className="demo-badge">DEMO</span>
          <span className="demo-text">
            静的デモ版（データはブラウザの localStorage のみに保存されます）
          </span>
          <div className="demo-role-switcher" role="group" aria-label="権限を切り替え">
            {ROLE_OPTIONS.map(opt => (
              <button
                key={opt.role}
                type="button"
                className={`demo-role-btn ${role === opt.role ? "active" : ""}`}
                onClick={() => handleRoleChange(opt.role)}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button type="button" className="demo-reset-btn" onClick={handleReset}>
            <RotateCcw size={13} /> 初期化
          </button>
        </div>
      </div>

      {user.role === "kiosk" ? (
        <KioskBoard key={`kiosk-${resetKey}`} initialUser={user} />
      ) : showSetting ? (
        <SettingClient
          key={`setting-${user.id}-${settingDate ?? "today"}-${resetKey}`}
          initialUser={user}
          initialDate={settingDate}
          onBack={() => navigate("home")}
        />
      ) : (
        <Dashboard
          key={`dash-${user.id}-${resetKey}`}
          initialUser={user}
          onOpenSetting={(date?: string) => navigate("setting", date)}
        />
      )}
    </>
  );
}
