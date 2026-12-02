import { NextRequest, NextResponse } from "next/server";
import { getChatGPTUser } from "../../chatgpt-auth";
import { database, getCurrentUser, isManager, USER_PUBLIC_COLUMNS, type AppUser } from "../../server";
import { revokeActiveMemberSessions } from "@/lib/app-session";

const ALL_ROLES = new Set(["admin", "staff", "participant", "kiosk"]);

export async function GET() {
  const identity = await getChatGPTUser();
  if (!identity) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const me = await getCurrentUser(identity);
  if (!isManager(me)) return NextResponse.json({ error: "権限がありません" }, { status: 403 });
  const users = await database().prepare(`SELECT ${USER_PUBLIC_COLUMNS} FROM users ORDER BY created_at, id`).all<AppUser>();
  return NextResponse.json({ me, users: users.results });
}

export async function POST(request: NextRequest) {
  const identity = await getChatGPTUser();
  if (!identity) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const me = await getCurrentUser(identity);
  if (!isManager(me)) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 80) {
    return NextResponse.json({ error: "氏名を入力してください（80文字以内）" }, { status: 400 });
  }

  const id = `member_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  await database()
    .prepare("INSERT INTO users (id, email, name, role, created_at) VALUES (?, '', ?, 'participant', ?)")
    .bind(id, name, now)
    .run();

  return NextResponse.json({ ok: true, id });
}

export async function PATCH(request: NextRequest) {
  const identity = await getChatGPTUser();
  if (!identity) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const me = await getCurrentUser(identity);
  if (!isManager(me)) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (
    !body ||
    typeof body.id !== "string" ||
    typeof body.name !== "string" ||
    !body.name.trim() ||
    body.name.length > 80 ||
    (body.role !== undefined && (typeof body.role !== "string" || !ALL_ROLES.has(body.role)))
  ) {
    return NextResponse.json({ error: "入力内容または権限を確認してください" }, { status: 400 });
  }

  const db = database();
  const target = await db.prepare("SELECT role FROM users WHERE id=?").bind(body.id).first<{ role: string }>();
  if (!target) return NextResponse.json({ error: "利用者が見つかりません" }, { status: 404 });

  const nextRole = typeof body.role === "string" ? body.role : undefined;
  const roleChanged = nextRole !== undefined && nextRole !== target.role;

  if (roleChanged) {
    // 自分自身の権限はどのロールであっても変更不可
    if (body.id === me.id) {
      return NextResponse.json({ error: "自分の権限は変更できません" }, { status: 400 });
    }
    if (me.role === "staff") {
      // 職員は admin 以外のユーザーを職員（staff）へ昇格させることのみ許可
      if (target.role === "admin" || nextRole !== "staff") {
        return NextResponse.json({ error: "職員権限では職員（staff）への昇格のみ可能です" }, { status: 403 });
      }
    } else if (me.role !== "admin") {
      return NextResponse.json({ error: "権限がありません" }, { status: 403 });
    }
  }

  if (nextRole === undefined || !roleChanged) {
    await db.prepare("UPDATE users SET name=? WHERE id=?").bind(body.name.trim(), body.id).run();
  } else {
    await db.prepare("UPDATE users SET name=?, role=? WHERE id=?").bind(body.name.trim(), nextRole, body.id).run();
  }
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
  if (target.role === "admin" && me.role !== "admin") {
    return NextResponse.json({ error: "権限がありません" }, { status: 403 });
  }
  await db.batch([
    db.prepare("DELETE FROM entries WHERE user_id=?").bind(id),
    db.prepare("DELETE FROM users WHERE id=?").bind(id),
  ]);
  await revokeActiveMemberSessions(id);
  return NextResponse.json({ ok: true });
}
