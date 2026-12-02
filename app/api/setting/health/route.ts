import { NextRequest, NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { database, getCurrentUser, isManager } from "@/app/server";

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
  if (!isManager(me)) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const date = request.nextUrl.searchParams.get("date") ?? "";
  if (!isValidDate(date)) return NextResponse.json({ error: "日付が不正です" }, { status: 400 });

  const db = database();
  const canViewKiosk = me.role === "staff";

  const rows = await db
    .prepare(
      `SELECT u.id AS user_id, u.name, u.role,
              e.planned, e.attended, e.health_score, e.symptom_category, e.symptom_detail, e.wants_interview, e.health_source, e.updated_at
       FROM users u
       LEFT JOIN entries e ON e.user_id = u.id AND e.date = ?
       WHERE u.role != 'kiosk'
       ORDER BY u.name ASC, u.created_at ASC`,
    )
    .bind(date)
    .all<{
      user_id: string;
      name: string;
      role: string;
      planned: number | null;
      attended: string | null;
      health_score: number | null;
      symptom_category: string | null;
      symptom_detail: string | null;
      wants_interview: number | null;
      health_source: string | null;
      updated_at: string | null;
    }>();

  const items = rows.results.map(row => {
    const isKioskEntry = row.health_source === "kiosk";
    // 管理者は共通アカウント経由の体調内容を閲覧不可（メタデータ含め完全マスク）
    const hideHealth = !canViewKiosk && isKioskEntry;
    return {
      user_id: row.user_id,
      name: row.name,
      role: row.role,
      planned: row.planned ?? 0,
      attended: row.attended ?? "unset",
      health_score: hideHealth ? null : (row.health_score ?? null),
      symptom_category: hideHealth ? "" : (row.symptom_category ?? ""),
      symptom_detail: hideHealth ? "" : (row.symptom_detail ?? ""),
      wants_interview: hideHealth ? 0 : (row.wants_interview ?? 0),
      health_source: hideHealth ? "" : (row.health_source ?? ""),
      updated_at: hideHealth ? null : (row.updated_at ?? null),
    };
  });

  return NextResponse.json({ me, date, canViewKiosk, items });
}
