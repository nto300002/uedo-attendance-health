import { NextRequest, NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { database, getCurrentUser } from "@/app/server";
import { touchSession } from "@/lib/app-session";
import { isValidDate, isWithinJstTodayWindow, parseHealthFields } from "@/lib/validation";

export async function POST(request: NextRequest) {
  const identity = await getChatGPTUser();
  if (!identity) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const me = await getCurrentUser(identity);
  if (me.role !== "kiosk") return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
  const date = body?.date;

  if (!body || !userId || !isValidDate(date) || !isWithinJstTodayWindow(date)) {
    return NextResponse.json({ error: "氏名・本日の日付・体調（5段階）を確認してください" }, { status: 400 });
  }
  const health = parseHealthFields(body, true);
  if (!health) {
    return NextResponse.json({ error: "体調・症状・備考の入力内容を確認してください" }, { status: 400 });
  }

  const db = database();
  const member = await db
    .prepare("SELECT id, name FROM users WHERE id = ? AND role = 'participant'")
    .bind(userId)
    .first<{ id: string; name: string }>();
  if (!member) {
    return NextResponse.json({ error: "選択された利用者が見つかりません" }, { status: 404 });
  }

  await db
    .prepare(
      `INSERT INTO entries (user_id, date, planned, attended, health, health_score, symptom_category, symptom_detail, wants_interview, health_source, comment, updated_at)
       VALUES (?, ?, 0, 'unset', ?, ?, ?, ?, ?, 'kiosk', '', ?)
       ON CONFLICT(user_id, date) DO UPDATE SET
         health = excluded.health,
         health_score = excluded.health_score,
         symptom_category = excluded.symptom_category,
         symptom_detail = excluded.symptom_detail,
         wants_interview = excluded.wants_interview,
         health_source = 'kiosk',
         updated_at = excluded.updated_at`,
    )
    .bind(
      member.id,
      date,
      health.healthLabel,
      health.healthScore,
      health.symptomCategory,
      health.symptomDetail,
      health.wantsInterview,
      new Date().toISOString(),
    )
    .run();

  // 共用端末セッションの 7 日間期限切れを防止
  await touchSession();

  return NextResponse.json({ ok: true, memberName: member.name });
}

export async function DELETE(request: NextRequest) {
  const identity = await getChatGPTUser();
  if (!identity) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const me = await getCurrentUser(identity);
  if (me.role !== "kiosk") return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const userId = request.nextUrl.searchParams.get("userId")?.trim() ?? "";
  const date = request.nextUrl.searchParams.get("date") ?? "";
  if (!userId || !isValidDate(date) || !isWithinJstTodayWindow(date)) {
    return NextResponse.json({ error: "利用者と本日の日付を確認してください" }, { status: 400 });
  }

  const db = database();
  const member = await db
    .prepare("SELECT id FROM users WHERE id = ? AND role = 'participant'")
    .bind(userId)
    .first();
  if (!member) return NextResponse.json({ error: "利用者が見つかりません" }, { status: 404 });

  await db.batch([
    db
      .prepare(
        `UPDATE entries
         SET health='', health_score=NULL, symptom_category='', symptom_detail='', wants_interview=0, health_source='', updated_at=?
         WHERE user_id=? AND date=? AND health_source='kiosk'`,
      )
      .bind(new Date().toISOString(), userId, date),
    db
      .prepare(
        `DELETE FROM entries
         WHERE user_id=? AND date=? AND health='' AND health_score IS NULL AND symptom_category='' AND symptom_detail='' AND wants_interview=0 AND health_source='' AND comment='' AND planned=0 AND attended='unset'`,
      )
      .bind(userId, date),
  ]);

  await touchSession();

  return NextResponse.json({ ok: true });
}
