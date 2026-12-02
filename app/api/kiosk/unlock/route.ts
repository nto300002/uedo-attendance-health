import { NextRequest, NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { database, getCurrentUser } from "@/app/server";
import { setActiveKioskMember } from "@/lib/app-session";
import {
  isValidPin,
  PIN_LOCK_DURATION_MS,
  PIN_MAX_FAILED_ATTEMPTS,
  verifyPin,
} from "@/lib/pin";

export async function POST(request: NextRequest) {
  const identity = await getChatGPTUser();
  if (!identity) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const me = await getCurrentUser(identity);
  if (me.role !== "kiosk") return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
  const pin = body?.pin;

  if (!userId) {
    return NextResponse.json({ error: "利用者を選択してください" }, { status: 400 });
  }
  if (!isValidPin(pin)) {
    return NextResponse.json({ error: "職員用PINは半角数字4桁で入力してください" }, { status: 400 });
  }

  const db = database();
  const member = await db
    .prepare("SELECT id, name, created_at FROM users WHERE id = ? AND role = 'participant'")
    .bind(userId)
    .first<{ id: string; name: string; created_at: string }>();

  if (!member) {
    return NextResponse.json({ error: "事前登録された利用者が見つかりません" }, { status: 404 });
  }

  const settingsRes = await db
    .prepare(
      "SELECT key, value FROM app_settings WHERE key IN ('kiosk_pin_hash', 'kiosk_pin_salt', 'kiosk_pin_failed_attempts', 'kiosk_pin_locked_until_ms')",
    )
    .all<{ key: string; value: string }>();

  const settings = new Map(settingsRes.results.map(r => [r.key, r.value]));
  const pinHash = settings.get("kiosk_pin_hash") ?? "";
  const pinSalt = settings.get("kiosk_pin_salt") ?? "";
  const failedAttempts = Number(settings.get("kiosk_pin_failed_attempts") ?? "0") || 0;
  const lockedUntilMs = Number(settings.get("kiosk_pin_locked_until_ms") ?? "0") || 0;

  if (!pinHash || !pinSalt) {
    return NextResponse.json(
      { error: "切り替え用の4桁PINが未設定です。職員・管理者が /setting の「PIN設定・利用者編集」タブで設定してください。" },
      { status: 503 },
    );
  }

  const now = Date.now();
  if (lockedUntilMs > now) {
    const remainMin = Math.ceil((lockedUntilMs - now) / 60000);
    return NextResponse.json(
      { error: `PINの誤入力が続いたため一時ロック中です（あと約${remainMin}分、または /setting でPINを再設定してください）` },
      { status: 429 },
    );
  }

  const upsert =
    "INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at";
  const nowIso = new Date().toISOString();

  const ok = await verifyPin(pin, pinHash, pinSalt);
  if (!ok) {
    const nextAttempts = failedAttempts + 1;
    const nextLockedUntil = nextAttempts >= PIN_MAX_FAILED_ATTEMPTS ? now + PIN_LOCK_DURATION_MS : 0;
    await db.batch([
      db.prepare(upsert).bind("kiosk_pin_failed_attempts", String(nextAttempts), nowIso),
      db.prepare(upsert).bind("kiosk_pin_locked_until_ms", String(nextLockedUntil), nowIso),
    ]);
    if (nextLockedUntil > 0) {
      return NextResponse.json(
        { error: "PINを5回連続で間違えたため、5分間ロックされました。" },
        { status: 429 },
      );
    }
    const remaining = PIN_MAX_FAILED_ATTEMPTS - nextAttempts;
    return NextResponse.json(
      { error: `職員用PINが違います（あと${remaining}回失敗すると一時ロックされます）` },
      { status: 401 },
    );
  }

  if (failedAttempts > 0 || lockedUntilMs > 0) {
    await db.batch([
      db.prepare(upsert).bind("kiosk_pin_failed_attempts", "0", nowIso),
      db.prepare(upsert).bind("kiosk_pin_locked_until_ms", "0", nowIso),
    ]);
  }

  await setActiveKioskMember(member.id);

  return NextResponse.json({
    ok: true,
    activeMember: {
      id: member.id,
      email: "",
      name: member.name,
      role: "participant",
      created_at: member.created_at,
    },
  });
}
