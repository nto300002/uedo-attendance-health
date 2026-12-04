import { NextRequest, NextResponse } from "next/server";
import { getChatGPTUser } from "../../chatgpt-auth";
import { database, getCurrentUser } from "../../server";
import { isValidDate, parseHealthFields } from "@/lib/validation";

async function resolveActor() {
  const identity = await getChatGPTUser();
  if (!identity) return { error: NextResponse.json({ error: "ログインが必要です" }, { status: 401 }) };
  const me = await getCurrentUser(identity);
  if (me.role === "kiosk") {
    return { error: NextResponse.json({ error: "権限がありません" }, { status: 403 }) };
  }
  return { userId: me.id, source: "personal" as const };
}

export async function PUT(request: NextRequest) {
  const actor = await resolveActor();
  if ("error" in actor) return actor.error;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (
    !body ||
    !isValidDate(body.date) ||
    typeof body.planned !== "boolean" ||
    !["unset", "yes", "no"].includes(String(body.attended)) ||
    typeof body.comment !== "string" ||
    body.comment.length > 1000
  ) {
    return NextResponse.json({ error: "入力内容を確認してください" }, { status: 400 });
  }
  const health = parseHealthFields(body, false);
  if (!health) return NextResponse.json({ error: "体調の入力内容を確認してください" }, { status: 400 });
  const healthSource = health.healthScore !== null || health.wantsInterview === 1 ? actor.source : "";

  await database()
    .prepare(
      `INSERT INTO entries (user_id, date, planned, attended, health, health_score, symptom_category, symptom_detail, wants_interview, health_source, comment, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, date) DO UPDATE SET
         planned = excluded.planned,
         attended = excluded.attended,
         health = excluded.health,
         health_score = excluded.health_score,
         symptom_category = excluded.symptom_category,
         symptom_detail = excluded.symptom_detail,
         wants_interview = excluded.wants_interview,
         health_source = excluded.health_source,
         comment = excluded.comment,
         updated_at = excluded.updated_at`,
    )
    .bind(
      actor.userId,
      body.date,
      body.planned ? 1 : 0,
      String(body.attended),
      health.healthLabel,
      health.healthScore,
      health.symptomCategory,
      health.symptomDetail,
      health.wantsInterview,
      healthSource,
      body.comment.trim(),
      new Date().toISOString(),
    )
    .run();
  return NextResponse.json({ ok: true });
}

export async function PATCH(request: NextRequest) {
  const actor = await resolveActor();
  if ("error" in actor) return actor.error;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || !isValidDate(body.date)) {
    return NextResponse.json({ error: "日付が不正です" }, { status: 400 });
  }
  const health = parseHealthFields(body, true);
  if (!health) {
    return NextResponse.json({ error: "体調（5段階）を選択し、入力内容を確認してください" }, { status: 400 });
  }

  await database()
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
      actor.userId,
      body.date,
      health.healthLabel,
      health.healthScore,
      health.symptomCategory,
      health.symptomDetail,
      health.wantsInterview,
      actor.source,
      new Date().toISOString(),
    )
    .run();
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const actor = await resolveActor();
  if ("error" in actor) return actor.error;

  const date = request.nextUrl.searchParams.get("date") ?? "";
  if (!isValidDate(date)) return NextResponse.json({ error: "日付が不正です" }, { status: 400 });
  const scope = request.nextUrl.searchParams.get("scope");
  const db = database();
  if (scope === "health") {
    await db.batch([
      db
        .prepare(
          "UPDATE entries SET health='', health_score=NULL, symptom_category='', symptom_detail='', wants_interview=0, health_source='', updated_at=? WHERE user_id=? AND date=?",
        )
        .bind(new Date().toISOString(), actor.userId, date),
      db
        .prepare(
          "DELETE FROM entries WHERE user_id=? AND date=? AND health='' AND health_score IS NULL AND symptom_category='' AND symptom_detail='' AND wants_interview=0 AND health_source='' AND comment='' AND planned=0 AND attended='unset'",
        )
        .bind(actor.userId, date),
    ]);
    return NextResponse.json({ ok: true });
  }
  await db.prepare("DELETE FROM entries WHERE user_id=? AND date=?").bind(actor.userId, date).run();
  return NextResponse.json({ ok: true });
}
