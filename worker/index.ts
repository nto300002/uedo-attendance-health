import handler from "vinext/server/fetch-handler";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function isCrossSiteApiRequest(request: Request, appOrigin?: string): boolean {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/") || !MUTATING_METHODS.has(request.method.toUpperCase())) {
    return false;
  }

  const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (fetchSite === "cross-site") return true;

  const origin = request.headers.get("origin");
  if (!origin) return false;

  const allowedOrigins = new Set<string>([url.origin]);
  if (appOrigin) {
    try {
      allowedOrigins.add(new URL(appOrigin).origin);
    } catch {
      // ignore invalid APP_ORIGIN
    }
  }
  return !allowedOrigins.has(origin);
}

function withSecurityHeaders(response: Response, pathname: string): Response {
  const headers = new Headers(response.headers);
  if (!headers.has("X-Content-Type-Options")) {
    headers.set("X-Content-Type-Options", "nosniff");
  }
  if (!headers.has("X-Frame-Options")) {
    headers.set("X-Frame-Options", "DENY");
  }
  if (!headers.has("Referrer-Policy")) {
    headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  }
  if (!headers.has("Permissions-Policy")) {
    headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  }
  if (pathname.startsWith("/api/") && !headers.has("Cache-Control")) {
    headers.set("Cache-Control", "no-store");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

const worker = {
  async fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext) {
    const url = new URL(request.url);
    if (isCrossSiteApiRequest(request, (env as { APP_ORIGIN?: string }).APP_ORIGIN)) {
      return withSecurityHeaders(
        new Response(JSON.stringify({ error: "不正なリクエスト元です" }), {
          status: 403,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        }),
        url.pathname,
      );
    }

    const response = await handler.fetch(request, env, ctx);
    return withSecurityHeaders(response, url.pathname);
  },
};

export default worker;
