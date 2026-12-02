import { env } from "cloudflare:workers";
import type { ChatGPTUser } from "./chatgpt-auth";

export type Role = "admin" | "staff" | "participant" | "kiosk";
export type AppUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  created_at: string;
  has_pin?: number;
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
export type Attendance = { id: string; date: string; name: string; user_id: string | null; planned: number; attended: string; guest: boolean };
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

// pin_hash / pin_salt を絶対に露出させないための明示カラム定義
export const USER_PUBLIC_COLUMNS =
  "id, email, name, role, created_at, (CASE WHEN pin_hash != '' THEN 1 ELSE 0 END) AS has_pin";

export function database() {
  if (!env.DB) throw new Error("Database is not configured");
  return env.DB;
}

export async function getCurrentUser(identity: ChatGPTUser): Promise<AppUser> {
  const db = database();
  const now = new Date().toISOString();
  await db
    .prepare(
      "INSERT INTO users (id,email,name,role,created_at) VALUES (?,?,?,CASE WHEN (SELECT COUNT(*) FROM users)=0 THEN 'admin' ELSE 'participant' END,?) ON CONFLICT DO NOTHING",
    )
    .bind(identity.userId, identity.email, identity.displayName || identity.email, now)
    .run();
  await db.prepare("UPDATE users SET email=? WHERE id=?").bind(identity.email, identity.userId).run();
  const user = await db
    .prepare(`SELECT ${USER_PUBLIC_COLUMNS} FROM users WHERE id=?`)
    .bind(identity.userId)
    .first<AppUser>();
  if (!user) throw new Error("User registration failed");
  return user;
}

export function isManager(user: AppUser) {
  return user.role === "admin" || user.role === "staff";
}
