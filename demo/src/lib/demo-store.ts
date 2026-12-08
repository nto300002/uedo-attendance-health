import { healthScoreToLabel, isUnhealthyScore } from "./health";

export type Role = "admin" | "staff" | "participant" | "kiosk";

export const LOCATION_SHORT_LABELS: Record<string, string> = {
  agetsuchi: "上土",
  nomizo: "野溝",
};

export type AppUser = {
  id: string;
  email: string;
  name: string;
  name_kana: string;
  prefer_hiragana?: number;
  location?: string;
  role: Role;
  created_at: string;
};

export type Entry = {
  user_id: string;
  date: string;
  planned: number;
  attended: string;
  health: string;
  health_score: number | null;
  symptom_category: string;
  symptom_detail: string;
  wants_interview: number;
  health_source: string;
  comment: string;
  updated_at: string;
};

export type GuestEntry = {
  id: string;
  date: string;
  name: string;
  planned: number;
  attended: string;
  updated_at: string;
};

export type Attendance = {
  id: string;
  date: string;
  name: string;
  user_id: string | null;
  planned: number;
  attended: string;
  guest: boolean;
};

export type HealthAlert = {
  user_id: string;
  name: string;
  date: string;
  health_score: number | null;
  symptom_category: string;
  symptom_detail: string;
  wants_interview: number;
  health_source?: string;
};

export type SettingHealthItem = {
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

type DemoState = {
  version: 1;
  currentRole: Role;
  users: AppUser[];
  entries: Entry[];
  guestEntries: GuestEntry[];
};

const STORAGE_KEY = "asobe_attendance_demo_v1";
const pad = (n: number) => String(n).padStart(2, "0");
export const todayDateKey = (offsetDays = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const ROLE_USER_IDS: Record<Role, string> = {
  staff: "demo_staff",
  admin: "demo_admin",
  participant: "demo_user_hanako",
  kiosk: "demo_kiosk",
};

function createSeedState(): DemoState {
  const now = new Date().toISOString();
  const today = todayDateKey(0);
  const yesterday = todayDateKey(-1);
  const tomorrow = todayDateKey(1);

  const users: AppUser[] = [
    { id: "demo_staff", email: "staff@demo.asobe.local", name: "佐藤 職員", name_kana: "さとう しょくいん", role: "staff", created_at: "2026-11-01T00:00:00.000Z" },
    { id: "demo_admin", email: "admin@demo.asobe.local", name: "鈴木 管理者", name_kana: "すずき かんりしゃ", role: "admin", created_at: "2026-11-01T00:01:00.000Z" },
    { id: "demo_kiosk", email: "kiosk@demo.asobe.local", name: "共通端末", name_kana: "", role: "kiosk", created_at: "2026-11-01T00:02:00.000Z" },
    { id: "demo_user_taro", email: "", name: "山田 太郎", name_kana: "やまだ たろう", location: "agetsuchi", role: "participant", created_at: "2026-11-02T00:00:00.000Z" },
    { id: "demo_user_hanako", email: "hanako@demo.asobe.local", name: "田中 花子", name_kana: "たなか はなこ", location: "agetsuchi", role: "participant", created_at: "2026-11-02T00:01:00.000Z" },
    { id: "demo_user_kenta", email: "", name: "高橋 健太", name_kana: "たかはし けんた", location: "nomizo", role: "participant", created_at: "2026-11-02T00:02:00.000Z" },
    { id: "demo_user_akiyama", email: "", name: "秋山 蓮", name_kana: "あきやま れん", prefer_hiragana: 1, location: "agetsuchi", role: "participant", created_at: "2026-11-02T00:03:00.000Z" },
    { id: "demo_user_ando", email: "", name: "安藤 美咲", name_kana: "あんどう みさき", prefer_hiragana: 0, location: "nomizo", role: "participant", created_at: "2026-11-02T00:04:00.000Z" },
  ];

  const entries: Entry[] = [
    {
      user_id: "demo_user_taro",
      date: today,
      planned: 1,
      attended: "yes",
      health: "悪い",
      health_score: 2,
      symptom_category: "頭痛・頭重感",
      symptom_detail: "朝から少し頭が重く、低気圧の影響かもしれません。",
      wants_interview: 1,
      health_source: "kiosk",
      comment: "",
      updated_at: now,
    },
    {
      user_id: "demo_user_hanako",
      date: today,
      planned: 1,
      attended: "yes",
      health: "とても良い",
      health_score: 5,
      symptom_category: "",
      symptom_detail: "よく眠れて元気です！",
      wants_interview: 0,
      health_source: "personal",
      comment: "午後まで作業予定です",
      updated_at: now,
    },
    {
      user_id: "demo_user_kenta",
      date: today,
      planned: 1,
      attended: "unset",
      health: "",
      health_score: null,
      symptom_category: "",
      symptom_detail: "",
      wants_interview: 0,
      health_source: "",
      comment: "",
      updated_at: now,
    },
    {
      user_id: "demo_user_hanako",
      date: yesterday,
      planned: 1,
      attended: "yes",
      health: "やや不調",
      health_score: 3,
      symptom_category: "睡眠不足・不眠・寝つきの悪さ",
      symptom_detail: "少し寝つきが悪かったです",
      wants_interview: 0,
      health_source: "personal",
      comment: "",
      updated_at: now,
    },
    {
      user_id: "demo_user_taro",
      date: tomorrow,
      planned: 1,
      attended: "unset",
      health: "",
      health_score: null,
      symptom_category: "",
      symptom_detail: "",
      wants_interview: 0,
      health_source: "",
      comment: "",
      updated_at: now,
    },
  ];

  return {
    version: 1,
    currentRole: "staff",
    users,
    entries,
    guestEntries: [],
  };
}

function loadState(): DemoState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoState;
      if (parsed && parsed.version === 1 && Array.isArray(parsed.users) && Array.isArray(parsed.entries)) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupted storage
  }
  const seed = createSeedState();
  saveState(seed);
  return seed;
}

function saveState(state: DemoState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function isManager(user: AppUser): boolean {
  return user.role === "admin" || user.role === "staff";
}

export function getCurrentDemoUser(): AppUser {
  const state = loadState();
  const id = ROLE_USER_IDS[state.currentRole];
  return state.users.find(u => u.id === id) ?? state.users[0];
}

export function getCurrentRole(): Role {
  return loadState().currentRole;
}

export function setCurrentRole(role: Role): AppUser {
  const state = loadState();
  state.currentRole = role;
  saveState(state);
  return getCurrentDemoUser();
}

export function resetDemoData(): AppUser {
  const seed = createSeedState();
  saveState(seed);
  return getCurrentDemoUser();
}

export function getData(month: string, requestedTarget: string) {
  const state = loadState();
  const me = getCurrentDemoUser();
  const target = isManager(me) ? (requestedTarget || "all") : me.id;
  const canViewKiosk = me.role === "staff";

  const rawEntries = state.entries
    .filter(e => e.date.startsWith(`${month}-`) && (target === "all" || e.user_id === target))
    .sort((a, b) => a.date.localeCompare(b.date));

  const entries = rawEntries.map(entry => {
    if (!canViewKiosk && entry.health_source === "kiosk" && entry.user_id !== me.id) {
      return {
        ...entry,
        health: "",
        health_score: null,
        symptom_category: "",
        symptom_detail: "",
        wants_interview: 0,
        health_source: "",
      };
    }
    return entry;
  });

  const users = isManager(me) ? state.users.filter(u => u.role !== "kiosk") : null;
  let attendance: Attendance[] = [];
  let healthAlerts: HealthAlert[] | null = null;

  if (isManager(me)) {
    const userMap = new Map(state.users.map(u => [u.id, u]));
    const registered: Attendance[] = state.entries
      .filter(e => e.date.startsWith(`${month}-`) && (e.planned === 1 || e.attended !== "unset"))
      .map(e => {
        const u = userMap.get(e.user_id);
        return {
          id: e.user_id,
          user_id: e.user_id,
          date: e.date,
          name: u?.name ?? "不明",
          planned: e.planned,
          attended: e.attended,
          guest: false,
        };
      });
    const guests: Attendance[] = state.guestEntries
      .filter(g => g.date.startsWith(`${month}-`) && (g.planned === 1 || g.attended !== "unset"))
      .map(g => ({
        id: g.id,
        user_id: null,
        date: g.date,
        name: g.name,
        planned: g.planned,
        attended: g.attended,
        guest: true,
      }));
    attendance = [...registered, ...guests].sort(
      (a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name),
    );

    healthAlerts = state.entries
      .filter(e => {
        if (!e.date.startsWith(`${month}-`)) return false;
        if (!canViewKiosk && e.health_source === "kiosk") return false;
        return e.health_score != null || e.wants_interview === 1;
      })
      .map(e => ({
        user_id: e.user_id,
        name: userMap.get(e.user_id)?.name ?? "不明",
        date: e.date,
        health_score: e.health_score,
        symptom_category: e.symptom_category,
        symptom_detail: e.symptom_detail,
        wants_interview: e.wants_interview,
        health_source: e.health_source,
      }))
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          (a.health_score ?? 99) - (b.health_score ?? 99) ||
          a.name.localeCompare(b.name),
      );
  }

  return { me, entries, users, attendance, healthAlerts: healthAlerts ?? [] };
}

export function saveEntry(payload: {
  date: string;
  planned: boolean;
  attended: string;
  healthScore: number | null;
  symptomCategory: string;
  symptomDetail: string;
  wantsInterview: boolean;
  comment: string;
}) {
  const state = loadState();
  const me = getCurrentDemoUser();
  const unhealthy = isUnhealthyScore(payload.healthScore);
  const symptomCategory = unhealthy ? payload.symptomCategory.trim() : "";
  const wantsInterview = payload.wantsInterview ? 1 : 0;
  const healthSource = payload.healthScore !== null || wantsInterview === 1 ? "personal" : "";

  const next: Entry = {
    user_id: me.id,
    date: payload.date,
    planned: payload.planned ? 1 : 0,
    attended: payload.attended,
    health: healthScoreToLabel(payload.healthScore),
    health_score: payload.healthScore,
    symptom_category: symptomCategory,
    symptom_detail: payload.symptomDetail.trim(),
    wants_interview: wantsInterview,
    health_source: healthSource,
    comment: payload.comment.trim(),
    updated_at: new Date().toISOString(),
  };

  const idx = state.entries.findIndex(e => e.user_id === me.id && e.date === payload.date);
  if (idx >= 0) state.entries[idx] = next;
  else state.entries.push(next);
  saveState(state);
}

export function saveTodayHealth(payload: {
  date: string;
  healthScore: number;
  symptomCategory: string;
  symptomDetail: string;
  wantsInterview: boolean;
}) {
  const state = loadState();
  const me = getCurrentDemoUser();
  const unhealthy = isUnhealthyScore(payload.healthScore);
  const symptomCategory = unhealthy ? payload.symptomCategory.trim() : "";
  const idx = state.entries.findIndex(e => e.user_id === me.id && e.date === payload.date);
  const prev = idx >= 0 ? state.entries[idx] : null;

  const next: Entry = {
    user_id: me.id,
    date: payload.date,
    planned: prev?.planned ?? 0,
    attended: prev?.attended ?? "unset",
    health: healthScoreToLabel(payload.healthScore),
    health_score: payload.healthScore,
    symptom_category: symptomCategory,
    symptom_detail: payload.symptomDetail.trim(),
    wants_interview: payload.wantsInterview ? 1 : 0,
    health_source: "personal",
    comment: prev?.comment ?? "",
    updated_at: new Date().toISOString(),
  };

  if (idx >= 0) state.entries[idx] = next;
  else state.entries.push(next);
  saveState(state);
}

export function deleteEntry(date: string, scope?: "health") {
  const state = loadState();
  const me = getCurrentDemoUser();
  const idx = state.entries.findIndex(e => e.user_id === me.id && e.date === date);
  if (idx < 0) return;

  if (scope === "health") {
    const e = state.entries[idx];
    const updated: Entry = {
      ...e,
      health: "",
      health_score: null,
      symptom_category: "",
      symptom_detail: "",
      wants_interview: 0,
      health_source: "",
      updated_at: new Date().toISOString(),
    };
    if (updated.planned === 0 && updated.attended === "unset" && updated.comment === "") {
      state.entries.splice(idx, 1);
    } else {
      state.entries[idx] = updated;
    }
  } else {
    state.entries.splice(idx, 1);
  }
  saveState(state);
}

export function saveAttendance(payload: {
  dates: string[];
  userId?: string;
  guestName?: string;
  guestId?: string;
  planned?: boolean;
  attended?: string;
}) {
  const state = loadState();
  const now = new Date().toISOString();
  const planned = payload.planned ? 1 : 0;
  const attended = payload.attended ?? "unset";

  if (payload.userId) {
    for (const date of payload.dates) {
      const idx = state.entries.findIndex(e => e.user_id === payload.userId && e.date === date);
      if (idx >= 0) {
        state.entries[idx] = { ...state.entries[idx], planned, attended, updated_at: now };
      } else {
        state.entries.push({
          user_id: payload.userId,
          date,
          planned,
          attended,
          health: "",
          health_score: null,
          symptom_category: "",
          symptom_detail: "",
          wants_interview: 0,
          health_source: "",
          comment: "",
          updated_at: now,
        });
      }
    }
  } else if (payload.guestId) {
    const idx = state.guestEntries.findIndex(g => g.id === payload.guestId);
    if (idx >= 0) {
      state.guestEntries[idx] = {
        ...state.guestEntries[idx],
        date: payload.dates[0],
        name: payload.guestName?.trim() || state.guestEntries[idx].name,
        planned,
        attended,
        updated_at: now,
      };
    }
  } else if (payload.guestName) {
    const name = payload.guestName.trim();
    for (const date of payload.dates) {
      const idx = state.guestEntries.findIndex(g => g.date === date && g.name === name);
      if (idx >= 0) {
        state.guestEntries[idx] = { ...state.guestEntries[idx], planned, attended, updated_at: now };
      } else {
        state.guestEntries.push({
          id: `guest_${crypto.randomUUID()}`,
          date,
          name,
          planned,
          attended,
          updated_at: now,
        });
      }
    }
  }
  saveState(state);
}

export function deleteAttendance(payload: {
  dates: string[];
  userId?: string;
  guestName?: string;
  guestId?: string;
}) {
  const state = loadState();
  const now = new Date().toISOString();
  if (payload.userId) {
    for (const date of payload.dates) {
      const idx = state.entries.findIndex(e => e.user_id === payload.userId && e.date === date);
      if (idx >= 0) {
        const e = { ...state.entries[idx], planned: 0, attended: "unset", updated_at: now };
        if (
          e.health === "" &&
          e.health_score == null &&
          e.symptom_category === "" &&
          e.symptom_detail === "" &&
          e.wants_interview === 0 &&
          e.health_source === "" &&
          e.comment === ""
        ) {
          state.entries.splice(idx, 1);
        } else {
          state.entries[idx] = e;
        }
      }
    }
  } else if (payload.guestId) {
    state.guestEntries = state.guestEntries.filter(g => g.id !== payload.guestId);
  } else if (payload.guestName) {
    const name = payload.guestName.trim();
    state.guestEntries = state.guestEntries.filter(g => !(payload.dates.includes(g.date) && g.name === name));
  }
  saveState(state);
}

export function getKioskMembers(date: string) {
  const state = loadState();
  return state.users
    .filter(u => u.role === "participant")
    .sort((a, b) => (a.name_kana || a.name).localeCompare(b.name_kana || b.name))
    .map(u => {
      const entry = state.entries.find(e => e.user_id === u.id && e.date === date);
      const hasTodayKioskHealth = Boolean(
        entry && entry.health_source === "kiosk" && (entry.health_score != null || entry.wants_interview === 1),
      );
      return {
        id: u.id,
        name: u.name,
        nameKana: u.name_kana || "",
        preferHiragana: u.prefer_hiragana === 1,
        hasTodayKioskHealth,
      };
    });
}

export function saveKioskHealth(payload: {
  userId: string;
  date: string;
  healthScore: number;
  symptomCategory: string;
  symptomDetail: string;
  wantsInterview: boolean;
}) {
  const state = loadState();
  const member = state.users.find(u => u.id === payload.userId && u.role === "participant");
  if (!member) throw new Error("選択された利用者が見つかりません");

  const unhealthy = isUnhealthyScore(payload.healthScore);
  const symptomCategory = unhealthy ? payload.symptomCategory.trim() : "";
  const idx = state.entries.findIndex(e => e.user_id === member.id && e.date === payload.date);
  const prev = idx >= 0 ? state.entries[idx] : null;

  const next: Entry = {
    user_id: member.id,
    date: payload.date,
    planned: prev?.planned ?? 0,
    attended: prev?.attended ?? "unset",
    health: healthScoreToLabel(payload.healthScore),
    health_score: payload.healthScore,
    symptom_category: symptomCategory,
    symptom_detail: payload.symptomDetail.trim(),
    wants_interview: payload.wantsInterview ? 1 : 0,
    health_source: "kiosk",
    comment: prev?.comment ?? "",
    updated_at: new Date().toISOString(),
  };

  if (idx >= 0) state.entries[idx] = next;
  else state.entries.push(next);
  saveState(state);
  return { memberName: member.name };
}

export function deleteKioskHealth(userId: string, date: string) {
  const state = loadState();
  const idx = state.entries.findIndex(
    e => e.user_id === userId && e.date === date && e.health_source === "kiosk",
  );
  if (idx < 0) return;
  const e = {
    ...state.entries[idx],
    health: "",
    health_score: null,
    symptom_category: "",
    symptom_detail: "",
    wants_interview: 0,
    health_source: "",
    updated_at: new Date().toISOString(),
  };
  if (e.planned === 0 && e.attended === "unset" && e.comment === "") {
    state.entries.splice(idx, 1);
  } else {
    state.entries[idx] = e;
  }
  saveState(state);
}

export function getSettingHealth(date: string) {
  const state = loadState();
  const me = getCurrentDemoUser();
  const canViewKiosk = me.role === "staff";

  const items: SettingHealthItem[] = state.users
    .filter(u => u.role !== "kiosk")
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(u => {
      const e = state.entries.find(row => row.user_id === u.id && row.date === date);
      const hideHealth = !canViewKiosk && e?.health_source === "kiosk";
      return {
        user_id: u.id,
        name: u.name,
        name_kana: u.name_kana || "",
        role: u.role,
        planned: e?.planned ?? 0,
        attended: e?.attended ?? "unset",
        health_score: hideHealth ? null : (e?.health_score ?? null),
        symptom_category: hideHealth ? "" : (e?.symptom_category ?? ""),
        symptom_detail: hideHealth ? "" : (e?.symptom_detail ?? ""),
        wants_interview: hideHealth ? 0 : (e?.wants_interview ?? 0),
        health_source: hideHealth ? "" : (e?.health_source ?? ""),
        updated_at: hideHealth ? null : (e?.updated_at ?? null),
      };
    });

  return { me, date, canViewKiosk, items };
}

export function getUsers() {
  const state = loadState();
  return { me: getCurrentDemoUser(), users: [...state.users] };
}

export function addUser(name: string, nameKana = "", preferHiragana = false, location = "") {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("氏名を入力してください");
  const state = loadState();
  state.users.push({
    id: `member_${crypto.randomUUID()}`,
    email: "",
    name: trimmed,
    name_kana: nameKana.trim(),
    prefer_hiragana: preferHiragana ? 1 : 0,
    location,
    role: "participant",
    created_at: new Date().toISOString(),
  });
  saveState(state);
}

export function updateUser(
  id: string,
  name: string,
  nameKana?: string,
  preferHiragana?: boolean,
  location?: string,
  role?: Role,
) {
  const state = loadState();
  const me = getCurrentDemoUser();
  const idx = state.users.findIndex(u => u.id === id);
  if (idx < 0) throw new Error("利用者が見つかりません");
  const target = state.users[idx];
  const roleChanged = role !== undefined && role !== target.role;
  if (roleChanged) {
    if (id === me.id) throw new Error("自分の権限は変更できません");
    if (me.role === "staff" && (target.role === "admin" || role !== "staff")) {
      throw new Error("職員権限では職員（staff）への昇格のみ可能です");
    }
  }
  state.users[idx] = {
    ...target,
    name: name.trim(),
    ...(nameKana !== undefined ? { name_kana: nameKana.trim() } : {}),
    ...(preferHiragana !== undefined ? { prefer_hiragana: preferHiragana ? 1 : 0 } : {}),
    ...(location !== undefined ? { location } : {}),
    ...(roleChanged && role ? { role } : {}),
  };
  saveState(state);
}

export function deleteUser(id: string) {
  const state = loadState();
  const me = getCurrentDemoUser();
  if (id === me.id) throw new Error("自分は削除できません");
  state.users = state.users.filter(u => u.id !== id);
  state.entries = state.entries.filter(e => e.user_id !== id);
  saveState(state);
}

export function saveSettingHealth(payload: {
  userId: string;
  date: string;
  healthScore: number;
  symptomCategory: string;
  symptomDetail: string;
  wantsInterview: boolean;
}) {
  const state = loadState();
  const me = getCurrentDemoUser();
  const idx = state.entries.findIndex(e => e.user_id === payload.userId && e.date === payload.date);
  const prev = idx >= 0 ? state.entries[idx] : null;
  if (me.role === "admin" && prev?.health_source === "kiosk") {
    throw new Error("管理者権限では共通アカウントから入力された体調記録は編集できません");
  }
  const unhealthy = isUnhealthyScore(payload.healthScore);
  const symptomCategory = unhealthy ? payload.symptomCategory.trim() : "";
  const next: Entry = {
    user_id: payload.userId,
    date: payload.date,
    planned: prev?.planned ?? 0,
    attended: prev?.attended ?? "unset",
    health: healthScoreToLabel(payload.healthScore),
    health_score: payload.healthScore,
    symptom_category: symptomCategory,
    symptom_detail: payload.symptomDetail.trim(),
    wants_interview: payload.wantsInterview ? 1 : 0,
    health_source: prev?.health_source === "kiosk" ? "kiosk" : "personal",
    comment: prev?.comment ?? "",
    updated_at: new Date().toISOString(),
  };
  if (idx >= 0) state.entries[idx] = next;
  else state.entries.push(next);
  saveState(state);
}

export function deleteSettingHealth(userId: string, date: string) {
  const state = loadState();
  const me = getCurrentDemoUser();
  const idx = state.entries.findIndex(e => e.user_id === userId && e.date === date);
  if (idx < 0) return;
  if (me.role === "admin" && state.entries[idx].health_source === "kiosk") {
    throw new Error("管理者権限では共通アカウントから入力された体調記録は削除できません");
  }
  const e = {
    ...state.entries[idx],
    health: "",
    health_score: null,
    symptom_category: "",
    symptom_detail: "",
    wants_interview: 0,
    health_source: "",
    updated_at: new Date().toISOString(),
  };
  if (e.planned === 0 && e.attended === "unset" && e.comment === "") {
    state.entries.splice(idx, 1);
  } else {
    state.entries[idx] = e;
  }
  saveState(state);
}
