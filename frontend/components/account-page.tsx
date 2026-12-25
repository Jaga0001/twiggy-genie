"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ProfileForm } from "./account";
import { api, ApiError, clearAccountStorage, type Profile } from "./genie-api";

export function ProfileScreen({ initialProfile, setup }: { initialProfile: Profile; setup: boolean }) {
  const [profile, setProfile] = useState(initialProfile);
  const [saved, setSaved] = useState(false);
  const [sessionState, setSessionState] = useState<"ready" | "checking" | "unavailable">("ready");

  useEffect(() => {
    async function verifyRestoredSession(event: PageTransitionEvent) {
      if (!event.persisted) return;
      setSessionState("checking");
      try {
        setProfile(await api<Profile>("profile"));
        setSessionState("ready");
      } catch (cause) {
        if (cause instanceof ApiError && cause.status === 401) {
          clearAccountStorage();
          window.location.replace("/");
        } else setSessionState("unavailable");
      }
    }
    window.addEventListener("pageshow", verifyRestoredSession);
    return () => window.removeEventListener("pageshow", verifyRestoredSession);
  }, []);

  if (sessionState !== "ready") return <main className="account-page" role="status">
    <h1>{sessionState === "checking" ? "Verifying your session" : "Profile unavailable"}</h1>
    <p>{sessionState === "checking" ? "Please wait while we verify your account." : "Your profile could not be verified. Refresh to try again."}</p>
  </main>;

  return <main className="account-page">
    <Link className="account-home" href="/">Back to Twiggy Genie</Link>
    <h1>{setup && !saved ? "Set up your food preferences" : "Your profile"}</h1>
    {setup && !saved && <p>Choose what works for you. You can edit these preferences later.</p>}
    {saved && <p role="status" className="profile-saved">Preferences saved. <Link href="/">Go to Genie</Link></p>}
    <ProfileForm profile={profile} onSave={updated => { setProfile(updated); setSaved(true); }}
      onSessionEnded={() => { clearAccountStorage(); window.location.replace("/"); }}
      onSignOut={async () => { await api("auth/logout", "POST"); clearAccountStorage(); window.location.replace("/"); }} />
  </main>;
}
