import { NextRequest, NextResponse } from "next/server";
import { getChatGPTUser } from "../../chatgpt-auth";
import { database, getCurrentUser } from "../../server";
export async function PUT(request: NextRequest) {
  const identity = await getChatGPTUser();
  if (!identity) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const me = await getCurrentUser(identity);
  const body = await request.json().catch(() => null) as Record<string, any> | null;
  if (!body || typeof body.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.date) || !Number.isFinite(Date.parse(body.date)) || new Date(body.date).toISOString().slice(0,10) !== body.date ||
      typeof body.planned !== "boolean" || !["unset","yes","no"].includes(body.attended) ||
      typeof body.health !== "string" || body.health.length > 50 ||
      typeof body.comment !== "string" || body.comment.length > 1000)
    return NextResponse.json({ error: "入力内容を確認してください" }, { status: 400 });
  await database().prepare("INSERT INTO entries (user_id,date,planned,attended,health,comment,updated_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(user_id,date) DO UPDATE SET planned=excluded.planned,attended=excluded.attended,health=excluded.health,comment=excluded.comment,updated_at=excluded.updated_at").bind(me.id, body.date, body.planned ? 1 : 0, body.attended, body.health.trim(), body.comment.trim(), new Date().toISOString()).run();
  return NextResponse.json({ ok: true });
}
export async function DELETE(request: NextRequest) {
  const identity = await getChatGPTUser();
  if (!identity) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const me = await getCurrentUser(identity);
  const date = request.nextUrl.searchParams.get("date") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: "日付が不正です" }, { status: 400 });
  await database().prepare("DELETE FROM entries WHERE user_id=? AND date=?").bind(me.id, date).run();
  return NextResponse.json({ ok: true });
}
