import { NextRequest, NextResponse } from "next/server";
import { getChatGPTUser } from "../../chatgpt-auth";
import { database, getCurrentUser, isManager, USER_PUBLIC_COLUMNS, type AppUser, type Entry, type Attendance, type HealthAlert } from "../../server";
import { getActiveKioskMember } from "@/lib/app-session";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const identity = await getChatGPTUser();
  if (!identity) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const me = await getCurrentUser(identity);
  const db = database();
  const month = request.nextUrl.searchParams.get("month") ?? "";
  if (!/^\d{4}-\d{2}$/.test(month)) return NextResponse.json({ error: "月の指定が不正です" }, { status: 400 });

  // 共通アカウント（kiosk）はサーバー側の active_member_id（3分以内）のみ閲覧可
  if (me.role === "kiosk") {
    const activeMember = await getActiveKioskMember();
    if (!activeMember) {
      return NextResponse.json({
        me,
        locked: true,
        activeMember: null,
        entries: [],
        users: null,
        attendance: [],
      });
    }
    const memberEntries = await db
      .prepare("SELECT * FROM entries WHERE user_id=? AND date LIKE ? ORDER BY date")
      .bind(activeMember.id, month + "-%")
      .all<Entry>();
    return NextResponse.json({
      me,
      locked: false,
      activeMember,
      entries: memberEntries.results,
      users: null,
      attendance: [],
    });
  }

  const target = isManager(me) ? (request.nextUrl.searchParams.get("user") || "all") : me.id;
  if (target !== me.id && target !== "all") {
    const exists = await db.prepare("SELECT id FROM users WHERE id=?").bind(target).first();
    if (!exists) return NextResponse.json({ error: "利用者が見つかりません" }, { status: 404 });
  }
  const entriesRes = target === "all"
    ? await db.prepare("SELECT * FROM entries WHERE date LIKE ? ORDER BY date").bind(month + "-%").all<Entry>()
    : await db.prepare("SELECT * FROM entries WHERE user_id=? AND date LIKE ? ORDER BY date").bind(target, month + "-%").all<Entry>();

  // 管理者（admin）は共通アカウント（kiosk）から入力された体調内容を閲覧不可
  const canViewKiosk = me.role === "staff";
  const entries = entriesRes.results.map(entry => {
    if (!canViewKiosk && entry.health_source === "kiosk" && entry.user_id !== me.id) {
      return {
        ...entry,
        health: "",
        health_score: null,
        symptom_category: "",
        symptom_detail: "",
        wants_interview: 0,
        health_source: "",
      };
    }
    return entry;
  });

  const users = isManager(me)
    ? await db.prepare(`SELECT ${USER_PUBLIC_COLUMNS} FROM users WHERE role != 'kiosk' ORDER BY created_at, id`).all<AppUser>()
    : null;
  let attendance: Attendance[] = [];
  let healthAlerts: HealthAlert[] | null = null;
  if (isManager(me)) {
    const registered = await db.prepare("SELECT e.user_id AS id,e.user_id,e.date,u.name,e.planned,e.attended FROM entries e JOIN users u ON u.id=e.user_id WHERE e.date LIKE ? AND (e.planned=1 OR e.attended!='unset') ORDER BY e.date,u.name").bind(month + "-%").all<Omit<Attendance, "guest">>();
    const guests = await db.prepare("SELECT id,date,name,planned,attended FROM guest_entries WHERE date LIKE ? AND (planned=1 OR attended!='unset') ORDER BY date,name").bind(month + "-%").all<Omit<Attendance, "guest" | "user_id">>();
    attendance = [
      ...registered.results.map(row => ({ ...row, guest: false })),
      ...guests.results.map(row => ({ ...row, user_id: null, guest: true })),
    ].sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));

    const alertsSql = canViewKiosk
      ? `SELECT e.user_id, u.name, e.date, e.health_score, e.symptom_category, e.symptom_detail, e.wants_interview, e.health_source
         FROM entries e
         JOIN users u ON u.id = e.user_id
         WHERE e.date LIKE ?
           AND (e.health_score IS NOT NULL OR e.wants_interview = 1)
         ORDER BY e.date ASC, COALESCE(e.health_score, 99) ASC, u.name ASC`
      : `SELECT e.user_id, u.name, e.date, e.health_score, e.symptom_category, e.symptom_detail, e.wants_interview, e.health_source
         FROM entries e
         JOIN users u ON u.id = e.user_id
         WHERE e.date LIKE ?
           AND e.health_source != 'kiosk'
           AND (e.health_score IS NOT NULL OR e.wants_interview = 1)
         ORDER BY e.date ASC, COALESCE(e.health_score, 99) ASC, u.name ASC`;

    const alerts = await db.prepare(alertsSql).bind(month + "-%").all<HealthAlert>();
    healthAlerts = alerts.results;
  }
  return NextResponse.json({
    me,
    entries,
    users: users?.results ?? null,
    attendance,
    ...(healthAlerts !== null ? { healthAlerts } : {}),
  });
}
