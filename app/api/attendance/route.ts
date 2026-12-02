import { NextRequest, NextResponse } from "next/server";
import { getChatGPTUser } from "../../chatgpt-auth";
import { database, getCurrentUser, isManager } from "../../server";

type Input = {
  dates?: unknown;
  userId?: unknown;
  guestName?: unknown;
  guestId?: unknown;
  planned?: unknown;
  attended?: unknown;
};
const validDate = (value: unknown): value is string =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

async function context() {
  const identity = await getChatGPTUser();
  if (!identity) return null;
  const me = await getCurrentUser(identity);
  return isManager(me) ? { me, db: database() } : null;
}

function parseTarget(body: Input) {
  const userId = typeof body.userId === "string" && body.userId ? body.userId : null;
  const guestName = typeof body.guestName === "string" ? body.guestName.trim() : "";
  const guestId = typeof body.guestId === "string" && body.guestId ? body.guestId : null;
  if (guestName.length > 80 || (userId && guestName) || (!userId && !guestName && !guestId)) return null;
  return { userId, guestName, guestId };
}

export async function PUT(request: NextRequest) {
  const access = await context();
  if (!access) return NextResponse.json({ error: "権限がありません" }, { status: 403 });
  const body = await request.json().catch(() => null) as Input | null;
  const dates = body?.dates;
  const target = body && parseTarget(body);
  if (!body || !Array.isArray(dates) || dates.length < 1 || dates.length > 62 ||
      new Set(dates).size !== dates.length || !dates.every(validDate) || !target ||
      typeof body.planned !== "boolean" || !["unset", "yes", "no"].includes(String(body.attended)) ||
      (target.guestId && dates.length !== 1)) {
    return NextResponse.json({ error: "入力内容を確認してください" }, { status: 400 });
  }
  const { db } = access;
  const now = new Date().toISOString();
  if (target.userId) {
    const user = await db.prepare("SELECT id FROM users WHERE id=?").bind(target.userId).first();
    if (!user) return NextResponse.json({ error: "利用者が見つかりません" }, { status: 404 });
    await db.batch(dates.map(date => db.prepare(
      "INSERT INTO entries (user_id,date,planned,attended,health,comment,updated_at) VALUES (?,?,?,?, '', '', ?) ON CONFLICT(user_id,date) DO UPDATE SET planned=excluded.planned,attended=excluded.attended,updated_at=excluded.updated_at"
    ).bind(target.userId, date, body.planned ? 1 : 0, body.attended, now)));
  } else if (target.guestId) {
    const existing = await db.prepare("SELECT id FROM guest_entries WHERE id=?").bind(target.guestId).first();
    if (!existing) return NextResponse.json({ error: "記録が見つかりません" }, { status: 404 });
    if (!target.guestName) return NextResponse.json({ error: "名前を入力してください" }, { status: 400 });
    await db.prepare("UPDATE guest_entries SET date=?,name=?,planned=?,attended=?,updated_at=? WHERE id=?")
      .bind(dates[0], target.guestName, body.planned ? 1 : 0, body.attended, now, target.guestId).run();
  } else {
    if (!target.guestName) return NextResponse.json({ error: "名前を入力してください" }, { status: 400 });
    await db.batch(dates.map(date => db.prepare(
      "INSERT INTO guest_entries (id,date,name,planned,attended,updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(date,name) DO UPDATE SET planned=excluded.planned,attended=excluded.attended,updated_at=excluded.updated_at"
    ).bind(crypto.randomUUID(), date, target.guestName, body.planned ? 1 : 0, body.attended, now)));
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const access = await context();
  if (!access) return NextResponse.json({ error: "権限がありません" }, { status: 403 });
  const body = await request.json().catch(() => null) as Input | null;
  const dates = body?.dates;
  const target = body && parseTarget(body);
  if (!body || !Array.isArray(dates) || dates.length < 1 || dates.length > 62 ||
      !dates.every(validDate) || !target) {
    return NextResponse.json({ error: "入力内容を確認してください" }, { status: 400 });
  }
  const { db } = access;
  if (target.userId) {
    await db.batch(dates.flatMap(date => [
      db.prepare("UPDATE entries SET planned=0,attended='unset',updated_at=? WHERE user_id=? AND date=?").bind(new Date().toISOString(), target.userId, date),
      db.prepare("DELETE FROM entries WHERE user_id=? AND date=? AND health='' AND health_score IS NULL AND symptom_category='' AND symptom_detail='' AND wants_interview=0 AND health_source='' AND comment='' AND planned=0 AND attended='unset'").bind(target.userId, date),
    ]));
  } else if (target.guestId) {
    await db.prepare("DELETE FROM guest_entries WHERE id=? AND date=?").bind(target.guestId, dates[0]).run();
  } else {
    await db.batch(dates.map(date => db.prepare("DELETE FROM guest_entries WHERE date=? AND name=?").bind(date, target.guestName)));
  }
  return NextResponse.json({ ok: true });
}
