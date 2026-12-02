import { NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getCurrentUser } from "@/app/server";
import { clearActiveKioskMember } from "@/lib/app-session";

export async function POST() {
  const identity = await getChatGPTUser();
  if (!identity) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const me = await getCurrentUser(identity);
  if (me.role !== "kiosk") return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  await clearActiveKioskMember();
  return NextResponse.json({ ok: true });
}
