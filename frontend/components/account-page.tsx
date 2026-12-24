"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Icon } from "./icon";
import { AccountForm, ProfileForm } from "./account";
import { api, ApiError, clearAccountStorage, type Profile } from "./genie-api";

export function SignInScreen({ register = false, profileNext = false, expired = false }: {
  register?: boolean; profileNext?: boolean; expired?: boolean;
}) {
  return <main className="auth-page">
    <header className="auth-header">
      <Link className="brand auth-brand" href="/" aria-label="Twiggy Genie home">
        <span className="brand-mark" aria-hidden="true"><Icon name="spark" size={19} /></span>
        <span>Twiggy <span className="brand-second">Genie</span></span>
      </Link>
    </header>
    <div className="auth-layout">
      <div className="auth-photo" aria-hidden="true">
        <Image src="/genie-bowl.webp" alt="" fill preload sizes="(max-width: 700px) 100vw, 56vw" />
      </div>
      <section className="auth-panel" aria-labelledby="auth-title">
        <div className="auth-content">
          <h1 id="auth-title">{register ? "Create an account" : "Sign in"}</h1>
          {expired && <p className="auth-notice" role="status">Your session expired. Sign in again to continue.</p>}
          <AccountForm initialRegister={register} alternateHref={register ? "/sign-in" : "/register"} onSuccess={async created => {
            window.location.replace(created ? "/profile?setup=1" : profileNext ? "/profile" : "/");
          }} />
        </div>
      </section>
    </div>
  </main>;
}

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
          window.location.replace("/sign-in?profile=1&expired=1");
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
      onSessionEnded={() => { clearAccountStorage(); window.location.replace("/sign-in?profile=1&expired=1"); }}
      onSignOut={async () => { await api("auth/logout", "POST"); clearAccountStorage(); window.location.replace("/sign-in"); }} />
  </main>;
}
