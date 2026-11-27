import { NextRequest, NextResponse } from "next/server";
import { getChatGPTUser } from "../../chatgpt-auth";
import { database, getCurrentUser, isManager } from "../../server";
export async function PATCH(request: NextRequest) {
  const identity = await getChatGPTUser();
  if (!identity) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const me = await getCurrentUser(identity);
  if (!isManager(me)) return NextResponse.json({ error: "権限がありません" }, { status: 403 });
  const body = await request.json().catch(() => null) as Record<string, any> | null;
  if (!body || typeof body.id !== "string" || typeof body.name !== "string" || !body.name.trim() || body.name.length > 80 ||
      (body.role !== undefined && (!["admin","staff","participant"].includes(body.role) || me.role !== "admin")))
    return NextResponse.json({ error: "入力内容または権限を確認してください" }, { status: 400 });
  const db = database();
  const target = await db.prepare("SELECT role FROM users WHERE id=?").bind(body.id).first<{ role: string }>();
  if (!target) return NextResponse.json({ error: "利用者が見つかりません" }, { status: 404 });
  if (body.role && body.id === me.id && body.role !== "admin") return NextResponse.json({ error: "自分の管理者権限は変更できません" }, { status: 400 });
  if (body.role === undefined) await db.prepare("UPDATE users SET name=? WHERE id=?").bind(body.name.trim(), body.id).run();
  else await db.prepare("UPDATE users SET name=?, role=? WHERE id=?").bind(body.name.trim(), body.role, body.id).run();
  return NextResponse.json({ ok: true });
}
export async function DELETE(request: NextRequest) {
  const identity = await getChatGPTUser();
  if (!identity) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const me = await getCurrentUser(identity);
  if (!isManager(me)) return NextResponse.json({ error: "権限がありません" }, { status: 403 });
  const id = request.nextUrl.searchParams.get("id");
  if (!id || id === me.id) return NextResponse.json({ error: "この利用者は削除できません" }, { status: 400 });
  const db = database();
  const target = await db.prepare("SELECT role FROM users WHERE id=?").bind(id).first<{ role: string }>();
  if (!target) return NextResponse.json({ error: "利用者が見つかりません" }, { status: 404 });
  if (target.role === "admin" && me.role !== "admin") return NextResponse.json({ error: "権限がありません" }, { status: 403 });
  await db.batch([db.prepare("DELETE FROM entries WHERE user_id=?").bind(id), db.prepare("DELETE FROM users WHERE id=?").bind(id)]);
  return NextResponse.json({ ok: true });
}
