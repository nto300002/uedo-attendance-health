import { NextRequest, NextResponse } from "next/server";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { database, getCurrentUser, isManager } from "@/app/server";
import { healthScoreToLabel, SYMPTOM_OPTIONS } from "@/lib/health";

export const dynamic = "force-dynamic";

const VALID_SYMPTOMS = new Set<string>(["", ...SYMPTOM_OPTIONS]);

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
      `SELECT u.id AS user_id, u.name, u.name_kana, u.role,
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
      name_kana: string;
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
    const hideHealth = !canViewKiosk && isKioskEntry;
    return {
      user_id: row.user_id,
      name: row.name,
      name_kana: row.name_kana || "",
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

export async function PUT(request: NextRequest) {
  const identity = await getChatGPTUser();
  if (!identity) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const me = await getCurrentUser(identity);
  if (!isManager(me)) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
  const date = body?.date;
  const rawScore = body?.healthScore;

  if (
    !body ||
    !userId ||
    !isValidDate(date) ||
    typeof rawScore !== "number" ||
    !Number.isInteger(rawScore) ||
    rawScore < 1 ||
    rawScore > 5
  ) {
    return NextResponse.json({ error: "対象者・日付・体調（5段階）を確認してください" }, { status: 400 });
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
  const targetUser = await db
    .prepare("SELECT id FROM users WHERE id = ? AND role != 'kiosk'")
    .bind(userId)
    .first();
  if (!targetUser) return NextResponse.json({ error: "対象の利用者が見つかりません" }, { status: 404 });

  const existing = await db
    .prepare("SELECT health_source FROM entries WHERE user_id = ? AND date = ?")
    .bind(userId, date)
    .first<{ health_source: string }>();

  if (me.role === "admin" && existing?.health_source === "kiosk") {
    return NextResponse.json(
      { error: "管理者権限では共通アカウントから入力された体調記録は編集できません" },
      { status: 403 },
    );
  }

  const nextSource = existing?.health_source === "kiosk" ? "kiosk" : "personal";

  await db
    .prepare(
      `INSERT INTO entries (user_id, date, planned, attended, health, health_score, symptom_category, symptom_detail, wants_interview, health_source, comment, updated_at)
       VALUES (?, ?, 0, 'unset', ?, ?, ?, ?, ?, ?, '', ?)
       ON CONFLICT(user_id, date) DO UPDATE SET
         health = excluded.health,
         health_score = excluded.health_score,
         symptom_category = excluded.symptom_category,
         symptom_detail = excluded.symptom_detail,
         wants_interview = excluded.wants_interview,
         health_source = excluded.health_source,
         updated_at = excluded.updated_at`,
    )
    .bind(
      userId,
      date,
      healthScoreToLabel(rawScore),
      rawScore,
      symptomCategory,
      symptomDetail,
      wantsInterview,
      nextSource,
      new Date().toISOString(),
    )
    .run();

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const identity = await getChatGPTUser();
  if (!identity) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const me = await getCurrentUser(identity);
  if (!isManager(me)) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const userId = request.nextUrl.searchParams.get("userId")?.trim() ?? "";
  const date = request.nextUrl.searchParams.get("date") ?? "";
  if (!userId || !isValidDate(date)) {
    return NextResponse.json({ error: "対象者と日付を確認してください" }, { status: 400 });
  }

  const db = database();
  const existing = await db
    .prepare("SELECT health_source FROM entries WHERE user_id = ? AND date = ?")
    .bind(userId, date)
    .first<{ health_source: string }>();

  if (me.role === "admin" && existing?.health_source === "kiosk") {
    return NextResponse.json(
      { error: "管理者権限では共通アカウントから入力された体調記録は削除できません" },
      { status: 403 },
    );
  }

  await db.batch([
    db
      .prepare(
        `UPDATE entries
         SET health='', health_score=NULL, symptom_category='', symptom_detail='', wants_interview=0, health_source='', updated_at=?
         WHERE user_id=? AND date=?`,
      )
      .bind(new Date().toISOString(), userId, date),
    db
      .prepare(
        `DELETE FROM entries
         WHERE user_id=? AND date=? AND health='' AND health_score IS NULL AND symptom_category='' AND symptom_detail='' AND wants_interview=0 AND health_source='' AND comment='' AND planned=0 AND attended='unset'`,
      )
      .bind(userId, date),
  ]);

  return NextResponse.json({ ok: true });
}
