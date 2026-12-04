import { env } from "cloudflare:workers";
import { googleSignInPath, safeRelativeReturnPath } from "@/app/chatgpt-auth";
import { isSecureOrigin, resolveAppOrigin } from "@/lib/google-oidc-core.mjs";
import { clearSessionCookie, getActiveSession } from "@/lib/app-session";

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!,
  );
}

function errorMessageFor(code: string | null): string | null {
  if (!code) return null;
  if (code === "google_denied") return "Google アカウントでのログインがキャンセルされました。もう一度お試しください。";
  if (code === "invalid_state") return "ログインの有効期限が切れたか、状態が一致しませんでした。もう一度お試しください。";
  if (code === "oauth_not_configured") return "Google 認証の設定が未完了です。管理者へご連絡ください。";
  return "ログインの確認に失敗しました。時間をおいてもう一度お試しください。";
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const returnTo = safeRelativeReturnPath(url.searchParams.get("return_to") ?? "/");
  const origin = resolveAppOrigin(request.url, env.APP_ORIGIN);
  const secure = isSecureOrigin(origin);

  if (await getActiveSession()) {
    return Response.redirect(new URL(returnTo, origin), 303);
  }

  const errorMessage = errorMessageFor(url.searchParams.get("error"));
  const loggedOut = url.searchParams.get("logged_out") === "1";
  const oauthReady = Boolean(env.GOOGLE_CLIENT_ID?.trim() && env.GOOGLE_CLIENT_SECRET?.trim());
  const siteTitle = "asobe出席体調管理アプリ";
  const signInHref = escapeHtml(googleSignInPath(returnTo));
  const noticeHtml = errorMessage
    ? `<p class="notice error" role="alert">${escapeHtml(errorMessage)}</p>`
    : loggedOut
      ? `<p class="notice info">ログアウトしました。再度利用する場合は Google アカウントでログインしてください。</p>`
      : `<p>asobe出席体調管理アプリを利用するには、Google アカウントでログインしてください。</p>`;
  const actionHtml = oauthReady
    ? `<a class="login-btn" href="${signInHref}">Google アカウントでログイン</a>`
    : `<p class="notice warn">Google 認証環境変数（GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET）が未設定のためログインできません。管理者が Worker シークレットを設定してください。</p>`;
  const isLocalDev =
    import.meta.env.DEV &&
    (url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "::1");
  const localDevHtml = isLocalDev
    ? `<div class="dev-box"><p class="dev-title">ローカル開発用ログイン（本番環境では非表示）</p><div class="dev-links"><a class="dev-btn" href="/auth/local?role=admin">管理者でログイン</a><a class="dev-btn" href="/auth/local?role=staff">職員でログイン</a><a class="dev-btn" href="/auth/local?role=participant">利用者でログイン</a><a class="dev-btn" href="/auth/local?role=kiosk">共通アカウントでログイン</a></div></div>`
    : "";

  const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${siteTitle}｜Google アカウントでログイン</title><style>
    body{--accent:#2c5e4f;font-family:system-ui,-apple-system,sans-serif;background:linear-gradient(180deg,rgba(246,249,246,.56) 0%,rgba(243,247,244,.66) 100%),url("/atelier-bg.jpg") center/cover fixed no-repeat;color:#1e3a32;min-height:100vh;display:grid;place-items:center;margin:0;padding:20px;box-sizing:border-box}
    main{background:rgba(255,255,255,.92);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid #d9e2dc;border-radius:18px;padding:32px;width:100%;max-width:440px;box-sizing:border-box;box-shadow:0 18px 60px rgba(30,58,50,.14)}
    .site-brand{display:flex;align-items:center;gap:12px;padding-bottom:20px;margin-bottom:22px;border-bottom:1px solid #e7ece8}
    .brand-mark{display:grid;place-items:center;width:40px;height:40px;border-radius:10px;background:var(--accent);color:white;font-weight:800;font-size:1.1rem}
    .site-title{font-weight:800;font-size:1.1rem}
    h1{font-size:1.3rem;margin:0 0 14px}p{line-height:1.7;margin:0 0 18px;color:#4a5d57}
    .notice{padding:12px 14px;border-radius:10px;font-size:.95rem}
    .notice.error{background:#fef2f2;color:#991b1b;border:1px solid #fecaca}
    .notice.warn{background:#fffbeb;color:#92400e;border:1px solid #fde68a}
    .notice.info{background:#f0fdf4;color:#166534;border:1px solid #bbf7d0}
    .login-btn{display:inline-flex;align-items:center;justify-content:center;width:100%;background:var(--accent);color:white;text-decoration:none;border:0;border-radius:10px;padding:12px 22px;font:inherit;font-weight:700;min-height:44px;box-sizing:border-box}
    .login-btn:hover{opacity:.92}
    .dev-box{margin-top:20px;padding-top:16px;border-top:1px dashed #cbd5d0}
    .dev-title{font-size:.82rem;font-weight:700;color:#5a6e67;margin:0 0 10px}
    .dev-links{display:grid;gap:8px}
    .dev-btn{display:inline-flex;align-items:center;justify-content:center;background:#edf5f0;color:#1e4d3d;text-decoration:none;border:1px solid #c9ded3;border-radius:9px;padding:9px 14px;font-size:.9rem;font-weight:700}
    .dev-btn:hover{background:#dff0e6}
  </style></head><body><main><div class="site-brand"><span class="brand-mark">A</span><span class="site-title">${siteTitle}</span></div><h1>Google アカウントでログイン</h1>${noticeHtml}${actionHtml}${localDevHtml}</main></body></html>`;

  const response = new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
  response.headers.set("Set-Cookie", clearSessionCookie(secure));
  return response;
}
