import { database } from "@/app/server";
import { startSession, sessionCookie } from "@/lib/app-session";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

const LOCAL_PROFILES = {
  admin: { id: "local_admin", email: "admin@local.test", name: "管理者テスト", role: "admin" },
  staff: { id: "local_staff", email: "staff@local.test", name: "職員テスト", role: "staff" },
  participant: { id: "local_participant", email: "user@local.test", name: "利用者テスト", role: "participant" },
  kiosk: { id: "local_kiosk", email: "kiosk@local.test", name: "共通端末", role: "kiosk" },
} as const;

export async function GET(request: Request) {
  if (!import.meta.env.DEV) {
    return new Response("Not Found", { status: 404 });
  }
  const url = new URL(request.url);
  if (!LOCAL_HOSTS.has(url.hostname.toLowerCase())) {
    return new Response("Not Found", { status: 404 });
  }

  const roleParam = url.searchParams.get("role") ?? "admin";
  const profile =
    roleParam === "staff"
      ? LOCAL_PROFILES.staff
      : roleParam === "participant"
        ? LOCAL_PROFILES.participant
        : roleParam === "kiosk"
          ? LOCAL_PROFILES.kiosk
          : LOCAL_PROFILES.admin;

  const db = database();
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO users (id, email, name, role, created_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, role = excluded.role`,
    )
    .bind(profile.id, profile.email, profile.name, profile.role, now)
    .run();

  const token = await startSession({
    userId: profile.id,
    email: profile.email,
    displayName: profile.name,
  });

  return new Response(null, {
    status: 303,
    headers: {
      Location: `${url.origin}/`,
      "Set-Cookie": sessionCookie(token, false),
      "Cache-Control": "no-store",
    },
  });
}
