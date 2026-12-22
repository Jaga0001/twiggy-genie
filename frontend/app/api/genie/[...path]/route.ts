import { NextRequest, NextResponse } from "next/server";

const session = "twiggy_session";
const allowed: Record<string, RegExp> = {
  GET: /^(profile|cart|orders\/[a-f0-9]{32})$/,
  POST: /^(auth\/(login|register|logout)|chat|orders\/[a-f0-9]{32}\/cancel)$/,
  PUT: /^profile$/,
  DELETE: /^cart$/,
};

async function forward(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const path = (await context.params).path.join("/");
  if (!allowed[request.method]?.test(path)) return NextResponse.json({ detail: "Unknown endpoint" }, { status: 404 });
  const origin = request.headers.get("origin");
  if (request.method !== "GET" &&
      (request.headers.get("sec-fetch-site") === "cross-site" ||
       (origin && URL.parse(origin)?.host !== request.headers.get("host")))) {
    return NextResponse.json({ detail: "Request origin is not allowed" }, { status: 403 });
  }
  if (path === "auth/logout") {
    const response = NextResponse.json({ signed_in: false });
    response.cookies.delete(session);
    return response;
  }
  const login = path.startsWith("auth/");
  const token = request.cookies.get(session)?.value;
  if (!login && !token) return NextResponse.json({ detail: "Sign in to continue" }, { status: 401 });

  try {
    const body = request.method === "POST" || request.method === "PUT" ? await request.text() : undefined;
    if (body && (body.length > 8000 || !request.headers.get("content-type")?.startsWith("application/json"))) {
      return NextResponse.json({ detail: "Expected a JSON request" }, { status: 400 });
    }
    const upstream = await fetch(`${process.env.TWIGGY_API_URL ?? "http://127.0.0.1:8000"}/${path}`, {
      method: request.method,
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(!login ? { Authorization: `Bearer ${token}` } : {}) },
      body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(path === "chat" ? 200_000 : 10_000),
    });
    if (upstream.status === 204) return new NextResponse(null, { status: 204 });
    const data = await upstream.json();
    const response = NextResponse.json(login && upstream.ok ? { signed_in: true } : data, {
      status: upstream.status,
      headers: { "Cache-Control": "no-store" },
    });
    if (login && upstream.ok) {
      if (typeof data.access_token !== "string") throw new Error("Missing access token");
      response.cookies.set(session, data.access_token, {
        httpOnly: true, sameSite: "lax", secure: origin ? origin.startsWith("https://") : request.nextUrl.protocol === "https:",
        maxAge: 3600, path: "/",
      });
    } else if (!login && upstream.status === 401) {
      response.cookies.delete(session);
    }
    return response;
  } catch {
    return NextResponse.json({ detail: "Genie is temporarily unavailable. Check the connection and try again." }, { status: 503 });
  }
}

export { forward as GET, forward as POST, forward as PUT, forward as DELETE };
