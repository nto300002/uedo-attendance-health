import { env } from "cloudflare:workers";
import { cookies } from "next/headers";
import { generateRandomToken, sha256Hex, OAUTH_TX_TTL_MS } from "./google-oidc-core.mjs";
import { KIOSK_IDLE_LOCK_MS } from "./pin";
import { USER_PUBLIC_COLUMNS, type AppUser } from "@/app/server";

export const SESSION_COOKIE = "uedo_attendance_session";
export const IDLE_LIMIT_MS = 7 * 24 * 60 * 60 * 1000;
const COOKIE_MAX_AGE = 30 * 24 * 60 * 60;

export type ActiveSession = {
  userId: string;
  email: string;
  displayName: string;
  expiresAt: number;
};

function db(): D1Database {
  if (!env.DB) throw new Error("D1 binding DB unavailable");
  return env.DB;
}

async function requestToken(): Promise<string | null> {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

export async function getActiveSession(): Promise<ActiveSession | null> {
  const token = await requestToken();
  if (!token) return null;
  const now = Date.now();
  const row = await db()
    .prepare("SELECT user_id, email, display_name, last_activity_ms FROM app_sessions WHERE token_hash = ?")
    .bind(await sha256Hex(token))
    .first<{ user_id: string; email: string; display_name: string; last_activity_ms: number }>();
  if (!row || !row.user_id || row.last_activity_ms <= now - IDLE_LIMIT_MS) return null;
  const email = typeof row.email === "string" ? row.email : "";
  const displayName =
    typeof row.display_name === "string" && row.display_name ? row.display_name : email || row.user_id;
  return { userId: row.user_id, email, displayName, expiresAt: row.last_activity_ms + IDLE_LIMIT_MS };
}

export async function startSession(identity: {
  userId: string;
  email: string;
  displayName: string;
}): Promise<string> {
  const now = Date.now();
  const token = generateRandomToken(32);
  await db()
    .prepare(
      "INSERT INTO app_sessions (token_hash, user_id, email, display_name, last_activity_ms, created_at_ms) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(await sha256Hex(token), identity.userId, identity.email, identity.displayName, now, now)
    .run();
  return token;
}

export async function endSession(): Promise<void> {
  const token = await requestToken();
  if (!token) return;
  await db().prepare("DELETE FROM app_sessions WHERE token_hash = ?").bind(await sha256Hex(token)).run();
}

export async function createOAuthState(params: {
  state: string;
  browserToken: string;
  nonce: string;
  codeVerifier: string;
  returnTo: string;
}): Promise<void> {
  const now = Date.now();
  const expiresAtMs = now + OAUTH_TX_TTL_MS;
  const database = db();
  await database.batch([
    database.prepare("DELETE FROM oauth_states WHERE expires_at_ms <= ?").bind(now),
    database
      .prepare(
        `INSERT INTO oauth_states (state_hash, browser_token_hash, nonce, code_verifier, return_to, expires_at_ms, created_at_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        await sha256Hex(params.state),
        await sha256Hex(params.browserToken),
        params.nonce,
        params.codeVerifier,
        params.returnTo,
        expiresAtMs,
        now,
      ),
  ]);
}

export async function consumeOAuthState(params: {
  state: string;
  browserToken: string;
}): Promise<{ nonce: string; codeVerifier: string; returnTo: string } | null> {
  if (!params.state || !params.browserToken) return null;
  const now = Date.now();
  const database = db();
  const stateHash = await sha256Hex(params.state);
  const browserTokenHash = await sha256Hex(params.browserToken);
  const row = await database
    .prepare("SELECT nonce, code_verifier, return_to, expires_at_ms FROM oauth_states WHERE state_hash = ? AND browser_token_hash = ?")
    .bind(stateHash, browserTokenHash)
    .first<{ nonce: string; code_verifier: string; return_to: string; expires_at_ms: number }>();
  if (!row) return null;
  const deleted = await database
    .prepare("DELETE FROM oauth_states WHERE state_hash = ? AND browser_token_hash = ? AND expires_at_ms > ?")
    .bind(stateHash, browserTokenHash, now)
    .run();
  if ((deleted.meta?.changes ?? 0) !== 1 || row.expires_at_ms <= now) {
    await database.prepare("DELETE FROM oauth_states WHERE state_hash = ?").bind(stateHash).run();
    return null;
  }
  return { nonce: row.nonce, codeVerifier: row.code_verifier, returnTo: row.return_to };
}

export function sessionCookie(token: string, secure = true): string {
  return `${SESSION_COOKIE}=${token}; Path=/; Max-Age=${COOKIE_MAX_AGE}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
}

export function clearSessionCookie(secure = true): string {
  return `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
}

export async function getActiveKioskMember(): Promise<AppUser | null> {
  const token = await requestToken();
  if (!token) return null;
  const now = Date.now();
  const tokenHash = await sha256Hex(token);
  const database = db();
  const row = await database
    .prepare("SELECT active_member_id, active_member_expires_at_ms FROM app_sessions WHERE token_hash = ?")
    .bind(tokenHash)
    .first<{ active_member_id: string | null; active_member_expires_at_ms: number | null }>();
  if (!row?.active_member_id || !row.active_member_expires_at_ms || row.active_member_expires_at_ms <= now) {
    if (row?.active_member_id) {
      await database
        .prepare("UPDATE app_sessions SET active_member_id = NULL, active_member_expires_at_ms = NULL WHERE token_hash = ?")
        .bind(tokenHash)
        .run();
    }
    return null;
  }
  const member = await database
    .prepare(`SELECT ${USER_PUBLIC_COLUMNS} FROM users WHERE id = ? AND role = 'participant'`)
    .bind(row.active_member_id)
    .first<AppUser>();
  if (!member) {
    await database
      .prepare("UPDATE app_sessions SET active_member_id = NULL, active_member_expires_at_ms = NULL WHERE token_hash = ?")
      .bind(tokenHash)
      .run();
    return null;
  }
  // 有効なリクエストのたびに 3 分期限とセッション最終アクティビティを延長
  await database
    .prepare("UPDATE app_sessions SET active_member_expires_at_ms = ?, last_activity_ms = ? WHERE token_hash = ?")
    .bind(now + KIOSK_IDLE_LOCK_MS, now, tokenHash)
    .run();
  return member;
}

export async function setActiveKioskMember(memberId: string): Promise<void> {
  const token = await requestToken();
  if (!token) return;
  const now = Date.now();
  const tokenHash = await sha256Hex(token);
  await db()
    .prepare(
      "UPDATE app_sessions SET active_member_id = ?, active_member_expires_at_ms = ?, last_activity_ms = ? WHERE token_hash = ?",
    )
    .bind(memberId, now + KIOSK_IDLE_LOCK_MS, now, tokenHash)
    .run();
}

export async function clearActiveKioskMember(): Promise<void> {
  const token = await requestToken();
  if (!token) return;
  const tokenHash = await sha256Hex(token);
  await db()
    .prepare("UPDATE app_sessions SET active_member_id = NULL, active_member_expires_at_ms = NULL WHERE token_hash = ?")
    .bind(tokenHash)
    .run();
}

export async function revokeActiveMemberSessions(memberId: string): Promise<void> {
  await db()
    .prepare("UPDATE app_sessions SET active_member_id = NULL, active_member_expires_at_ms = NULL WHERE active_member_id = ?")
    .bind(memberId)
    .run();
}
