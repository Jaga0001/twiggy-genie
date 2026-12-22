import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ProfileScreen } from "../../components/account-page";
import type { Profile } from "../../components/genie-api";
import { backendRequest, sessionCookie } from "../backend";

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ setup?: string }> }) {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) redirect("/sign-in?profile=1");

  const response = await backendRequest("profile", token).catch(() => null);
  if (response?.status === 401) redirect("/sign-in?profile=1&expired=1");
  if (!response?.ok) {
    return <main className="account-page">
      <h1>Could not load your profile</h1>
      <p>Your saved preferences could not be reached. Refresh to try again.</p>
      <Link className="account-home" href="/">Back to Twiggy Genie</Link>
    </main>;
  }
  const profile: Profile = await response.json();
  return <ProfileScreen initialProfile={profile} setup={(await searchParams).setup === "1"} />;
}
