import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { backendRequest, sessionCookie } from "../../../backend";
const allowed: Record<string, RegExp> = {
  GET: /^(session|profile|cart|orders(?:\/[a-f0-9]{32})?)$/,
  POST: /^(auth\/(login|register|logout)|chat|orders\/[a-f0-9]{32}\/cancel)$/,
  PUT: /^(profile|cart\/items\/D[0-9]{4})$/,
  DELETE: /^(cart|chat\/[a-f0-9]{32})$/,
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
    const response = NextResponse.json({ signed_in: false }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.delete(sessionCookie);
    return response;
  }
  const login = path.startsWith("auth/");
  const token = request.cookies.get(sessionCookie)?.value;
  if (path === "session") {
    return NextResponse.json({ has_session: Boolean(token), chat_scope: token ? createHash("sha256").update(token).digest("hex") : null }, { headers: { "Cache-Control": "no-store" } });
  }
  if (!login && !token) return NextResponse.json({ detail: "Sign in to continue." }, {
    status: 401, headers: { "Cache-Control": "no-store" },
  });

  try {
    const body = request.method === "POST" || request.method === "PUT" ? await request.text() : undefined;
    if (body && (body.length > 8000 || !request.headers.get("content-type")?.startsWith("application/json"))) {
      return NextResponse.json({ detail: "Expected a JSON request" }, { status: 400 });
    }
    const upstream = await backendRequest(path, login ? undefined : token, {
      method: request.method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body,
    });
    if (upstream.status === 204) return new NextResponse(null, { status: 204 });
    const data = await upstream.json();
    const responseBody = login && upstream.ok ? { signed_in: true } :
      !login && upstream.status === 401 ? { detail: "Your session has expired. Sign in again." } : data;
    const response = NextResponse.json(responseBody, {
      status: upstream.status,
      headers: { "Cache-Control": "no-store" },
    });
    if (login && upstream.ok) {
      if (typeof data.access_token !== "string") throw new Error("Missing access token");
      response.cookies.set(sessionCookie, data.access_token, {
        httpOnly: true, sameSite: "lax", secure: origin ? origin.startsWith("https://") : request.nextUrl.protocol === "https:",
        maxAge: 3600, path: "/",
      });
    } else if (!login && upstream.status === 401) {
      response.cookies.delete(sessionCookie);
    }
    return response;
  } catch (cause) {
    if (cause instanceof Error && cause.name === "TimeoutError") {
      return NextResponse.json({ detail: "Genie timed out. Check your cart or order status before repeating an action." }, { status: 504 });
    }
    return NextResponse.json({ detail: "Genie is temporarily unavailable. Check the connection and try again." }, { status: 503 });
  }
}

export { forward as GET, forward as POST, forward as PUT, forward as DELETE };
