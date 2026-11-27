import { NextRequest, NextResponse } from "next/server";
import { getChatGPTUser } from "../../chatgpt-auth";
import { database, getCurrentUser, isManager, type AppUser, type Entry, type Attendance } from "../../server";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  const identity = await getChatGPTUser();
  if (!identity) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const me = await getCurrentUser(identity);
  const db = database();
  const month = request.nextUrl.searchParams.get("month") ?? "";
  if (!/^\d{4}-\d{2}$/.test(month)) return NextResponse.json({ error: "月の指定が不正です" }, { status: 400 });
  const target = isManager(me) ? (request.nextUrl.searchParams.get("user") || "all") : me.id;
  if (target !== me.id && target !== "all") {
    const exists = await db.prepare("SELECT id FROM users WHERE id=?").bind(target).first();
    if (!exists) return NextResponse.json({ error: "利用者が見つかりません" }, { status: 404 });
  }
  const entries = target === "all"
    ? await db.prepare("SELECT * FROM entries WHERE date LIKE ? ORDER BY date").bind(month + "-%").all<Entry>()
    : await db.prepare("SELECT * FROM entries WHERE user_id=? AND date LIKE ? ORDER BY date").bind(target, month + "-%").all<Entry>();
  const users = isManager(me) ? await db.prepare("SELECT * FROM users ORDER BY created_at, id").all<AppUser>() : null;
  let attendance: Attendance[] = [];
  if (isManager(me)) {
    const registered = await db.prepare("SELECT e.user_id AS id,e.user_id,e.date,u.name,e.planned,e.attended FROM entries e JOIN users u ON u.id=e.user_id WHERE e.date LIKE ? AND (e.planned=1 OR e.attended!='unset') ORDER BY e.date,u.name").bind(month + "-%").all<Omit<Attendance, "guest">>();
    const guests = await db.prepare("SELECT id,date,name,planned,attended FROM guest_entries WHERE date LIKE ? AND (planned=1 OR attended!='unset') ORDER BY date,name").bind(month + "-%").all<Omit<Attendance, "guest" | "user_id">>();
    attendance = [
      ...registered.results.map(row => ({ ...row, guest: false })),
      ...guests.results.map(row => ({ ...row, user_id: null, guest: true })),
    ].sort((a,b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
  }
  return NextResponse.json({ me, entries: entries.results, users: users?.results ?? null, attendance });
}
