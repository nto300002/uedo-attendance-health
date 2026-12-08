import { NextRequest, NextResponse } from "next/server";
import { getChatGPTUser } from "../../chatgpt-auth";
import { database, getCurrentUser, isManager, USER_PUBLIC_COLUMNS, type AppUser } from "../../server";

const ALL_ROLES = new Set(["admin", "staff", "participant", "kiosk"]);
const VALID_LOCATIONS = new Set(["", "agetsuchi", "nomizo"]);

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
  const nameKana = typeof body?.name_kana === "string" ? body.name_kana.trim() : "";
  const preferHiragana = body?.prefer_hiragana === true || body?.prefer_hiragana === 1 ? 1 : 0;
  const location = typeof body?.location === "string" ? body.location.trim() : "";
  if (!name || name.length > 80) {
    return NextResponse.json({ error: "氏名を入力してください（80文字以内）" }, { status: 400 });
  }
  if (nameKana.length > 120) {
    return NextResponse.json({ error: "ふりがなは120文字以内で入力してください" }, { status: 400 });
  }
  if (!VALID_LOCATIONS.has(location)) {
    return NextResponse.json({ error: "拠点の指定が不正です" }, { status: 400 });
  }

  const id = `member_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  await database()
    .prepare("INSERT INTO users (id, email, name, name_kana, prefer_hiragana, location, role, created_at) VALUES (?, '', ?, ?, ?, ?, 'participant', ?)")
    .bind(id, name, nameKana, preferHiragana, location, now)
    .run();

  return NextResponse.json({ ok: true, id });
}

export async function PATCH(request: NextRequest) {
  const identity = await getChatGPTUser();
  if (!identity) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const me = await getCurrentUser(identity);
  if (!isManager(me)) return NextResponse.json({ error: "権限がありません" }, { status: 403 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const nameKana = typeof body?.name_kana === "string" ? body.name_kana.trim() : undefined;
  const location = typeof body?.location === "string" ? body.location.trim() : undefined;
  const preferHiragana =
    body?.prefer_hiragana === undefined
      ? undefined
      : body.prefer_hiragana === true || body.prefer_hiragana === 1
        ? 1
        : 0;
  if (
    !body ||
    typeof body.id !== "string" ||
    typeof body.name !== "string" ||
    !body.name.trim() ||
    body.name.length > 80 ||
    (nameKana !== undefined && nameKana.length > 120) ||
    (location !== undefined && !VALID_LOCATIONS.has(location)) ||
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

  const sets: string[] = ["name=?"];
  const params: (string | number)[] = [body.name.trim()];
  if (nameKana !== undefined) {
    sets.push("name_kana=?");
    params.push(nameKana);
  }
  if (preferHiragana !== undefined) {
    sets.push("prefer_hiragana=?");
    params.push(preferHiragana);
  }
  if (location !== undefined) {
    sets.push("location=?");
    params.push(location);
  }
  if (roleChanged && nextRole) {
    sets.push("role=?");
    params.push(nextRole);
  }
  params.push(body.id);
  await db.prepare(`UPDATE users SET ${sets.join(", ")} WHERE id=?`).bind(...params).run();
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
    db.prepare("DELETE FROM app_sessions WHERE user_id=?").bind(id),
    db.prepare("DELETE FROM entries WHERE user_id=?").bind(id),
    db.prepare("DELETE FROM users WHERE id=?").bind(id),
  ]);
  return NextResponse.json({ ok: true });
}
