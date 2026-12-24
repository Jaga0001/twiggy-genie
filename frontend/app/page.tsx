import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell } from "../components/app-shell";
import type { Profile } from "../components/genie-api";
import { backendRequest, sessionCookie } from "./backend";

export default async function Home() {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) redirect("/sign-in");

  const response = await backendRequest("profile", token).catch(() => null);
  if (response?.status === 401) redirect("/sign-in?expired=1");
  if (!response?.ok) return <main className="account-page">
    <h1>Twiggy Genie is temporarily unavailable</h1>
    <p>We couldn’t verify your session with the food concierge. Refresh to try again.</p>
    <Link className="account-home" href="/sign-in">Go to sign in</Link>
  </main>;

  const profile: Profile = await response.json();
  return <AppShell initialProfile={profile} />;
}
