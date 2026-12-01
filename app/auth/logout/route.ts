import { env } from "cloudflare:workers";
import { isSecureOrigin, resolveAppOrigin } from "@/lib/google-oidc-core.mjs";
import { clearSessionCookie, endSession } from "@/lib/app-session";

async function handleLogout(request: Request): Promise<Response> {
  const origin = resolveAppOrigin(request.url, env.APP_ORIGIN);
  const secure = isSecureOrigin(origin);
  await endSession();
  return new Response(null, {
    status: 303,
    headers: {
      Location: `${origin}/session?logged_out=1`,
      "Set-Cookie": clearSessionCookie(secure),
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(request: Request) {
  return handleLogout(request);
}

export async function POST(request: Request) {
  return handleLogout(request);
}
