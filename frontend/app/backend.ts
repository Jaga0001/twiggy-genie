export const sessionCookie = "twiggy_session";

export function backendRequest(path: string, token?: string, options?: RequestInit) {
  const headers = new Headers(options?.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(`${process.env.TWIGGY_API_URL ?? "http://127.0.0.1:8000"}/${path}`, {
    ...options,
    headers,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(path === "chat" ? 200_000 : 10_000),
  });
}
