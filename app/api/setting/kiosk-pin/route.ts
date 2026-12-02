import { NextRequest, NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { database, getCurrentUser, isManager } from "@/app/server";
import { hashPin, isValidPin } from "@/lib/pin";

export const dynamic = "force-dynamic";

export async function GET() {
  const identity = await getChatGPTUser();
  if (!identity) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const me = await getCurrentUser(identity);
  if (!isManager(me)) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const row = await database()
    .prepare("SELECT value, updated_at FROM app_settings WHERE key = 'kiosk_pin_hash'")
    .first<{ value: string; updated_at: string }>();

  return NextResponse.json({
    configured: Boolean(row?.value),
    updatedAt: row?.updated_at ?? null,
  });
}

export async function PUT(request: NextRequest) {
  const identity = await getChatGPTUser();
  if (!identity) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const me = await getCurrentUser(identity);
  if (!isManager(me)) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const pin = body?.pin;
  const confirmPin = body?.confirmPin;

  if (!isValidPin(pin)) {
    return NextResponse.json({ error: "PINは半角数字4桁で入力してください" }, { status: 400 });
  }
  if (!isValidPin(confirmPin) || confirmPin !== pin) {
    return NextResponse.json({ error: "確認用の4桁PINが一致しません" }, { status: 400 });
  }

  const { hash, salt } = await hashPin(pin);
  const now = new Date().toISOString();
  const db = database();
  const upsert =
    "INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at";

  await db.batch([
    db.prepare(upsert).bind("kiosk_pin_hash", hash, now),
    db.prepare(upsert).bind("kiosk_pin_salt", salt, now),
    db.prepare(upsert).bind("kiosk_pin_failed_attempts", "0", now),
    db.prepare(upsert).bind("kiosk_pin_locked_until_ms", "0", now),
  ]);

  return NextResponse.json({ ok: true, configured: true, updatedAt: now });
}
