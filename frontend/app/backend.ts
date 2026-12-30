export const sessionCookie = "twiggy_session";

export function backendRequest(path: string, token?: string, options?: RequestInit) {
  const headers = new Headers(options?.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(`${process.env.TWIGGY_API_URL ?? "http://127.0.0.1:8000"}/${path}`, {
    ...options,
    headers,
    cache: "no-store",
    redirect: "error",
    // Login may have to wake a sleeping Render instance, which can take about a minute.
    signal: AbortSignal.timeout(path === "chat" ? 200_000 : path.startsWith("auth/") ? 90_000 : 10_000),
  });
}
