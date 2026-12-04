import { NextRequest, NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { database, getCurrentUser } from "@/app/server";

export const dynamic = "force-dynamic";

function isValidDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

export async function GET(request: NextRequest) {
  const identity = await getChatGPTUser();
  if (!identity) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const me = await getCurrentUser(identity);
  if (me.role !== "kiosk") return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const date = request.nextUrl.searchParams.get("date") ?? "";
  if (!isValidDate(date)) return NextResponse.json({ error: "日付が不正です" }, { status: 400 });

  const db = database();
  // 共通端末には氏名一覧と「本日kiosk入力済みか」のフラグのみ返し、体調・備考・面談希望の内容は一切返さない
  const rows = await db
    .prepare(
      `SELECT u.id, u.name, u.name_kana, u.prefer_hiragana,
              CASE WHEN e.health_source = 'kiosk' AND (e.health_score IS NOT NULL OR e.wants_interview = 1) THEN 1 ELSE 0 END AS has_today_kiosk_health
       FROM users u
       LEFT JOIN entries e ON e.user_id = u.id AND e.date = ?
       WHERE u.role = 'participant'
       ORDER BY CASE WHEN u.name_kana != '' THEN u.name_kana ELSE u.name END ASC, u.created_at ASC`,
    )
    .bind(date)
    .all<{ id: string; name: string; name_kana: string; prefer_hiragana: number; has_today_kiosk_health: number }>();

  return NextResponse.json({
    members: rows.results.map(r => ({
      id: r.id,
      name: r.name,
      nameKana: r.name_kana || "",
      preferHiragana: r.prefer_hiragana === 1,
      hasTodayKioskHealth: r.has_today_kiosk_health === 1,
    })),
  });
}
