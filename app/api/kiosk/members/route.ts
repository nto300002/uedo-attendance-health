import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { database, getCurrentUser } from "@/app/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const identity = await getChatGPTUser();
  if (!identity) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const me = await getCurrentUser(identity);
  if (me.role !== "kiosk") return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const db = database();
  const [membersRes, pinRow] = await Promise.all([
    db
      .prepare("SELECT id, name FROM users WHERE role = 'participant' ORDER BY name ASC, created_at ASC")
      .all<{ id: string; name: string }>(),
    db.prepare("SELECT value FROM app_settings WHERE key = 'kiosk_pin_hash'").first<{ value: string }>(),
  ]);

  return NextResponse.json({
    pinConfigured: Boolean(pinRow?.value),
    members: membersRes.results.map(r => ({
      id: r.id,
      name: r.name,
    })),
  });
}
