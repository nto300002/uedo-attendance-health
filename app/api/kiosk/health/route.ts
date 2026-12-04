import { NextRequest, NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { database, getCurrentUser } from "@/app/server";
import { touchSession } from "@/lib/app-session";
import { healthScoreToLabel, SYMPTOM_OPTIONS } from "@/lib/health";

const VALID_SYMPTOMS = new Set<string>(["", ...SYMPTOM_OPTIONS]);

function isValidDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

// JST 基準で当日 ±1 日以内のみ許可（過去日・未来日の任意指定を防止）
function isWithinJstTodayWindow(date: string): boolean {
  const jstNow = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const todayUtcMs = Date.UTC(jstNow.getUTCFullYear(), jstNow.getUTCMonth(), jstNow.getUTCDate());
  const targetMs = Date.parse(`${date}T00:00:00Z`);
  return Math.abs(targetMs - todayUtcMs) <= 24 * 60 * 60 * 1000;
}

export async function POST(request: NextRequest) {
  const identity = await getChatGPTUser();
  if (!identity) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const me = await getCurrentUser(identity);
  if (me.role !== "kiosk") return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
  const date = body?.date;
  const rawScore = body?.healthScore;

  if (
    !body ||
    !userId ||
    !isValidDate(date) ||
    !isWithinJstTodayWindow(date) ||
    typeof rawScore !== "number" ||
    !Number.isInteger(rawScore) ||
    rawScore < 1 ||
    rawScore > 5
  ) {
    return NextResponse.json({ error: "氏名・本日の日付・体調（5段階）を確認してください" }, { status: 400 });
  }

  const isUnhealthy = rawScore <= 3;
  const rawSymptom = typeof body.symptomCategory === "string" ? body.symptomCategory.trim() : "";
  const symptomCategory = isUnhealthy ? rawSymptom : "";
  if (!VALID_SYMPTOMS.has(symptomCategory)) {
    return NextResponse.json({ error: "不調の原因・症状の指定が不正です" }, { status: 400 });
  }

  const symptomDetail = typeof body.symptomDetail === "string" ? body.symptomDetail.trim() : "";
  if (symptomDetail.length > 500) {
    return NextResponse.json({ error: "備考は500文字以内で入力してください" }, { status: 400 });
  }

  const wantsInterview = body.wantsInterview === true ? 1 : 0;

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
      healthScoreToLabel(rawScore),
      rawScore,
      symptomCategory,
      symptomDetail,
      wantsInterview,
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
