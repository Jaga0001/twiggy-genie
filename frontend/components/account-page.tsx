"use client";

import { useState } from "react";
import Link from "next/link";
import { AccountForm, ProfileForm } from "./account";
import { api, type Profile } from "./genie-api";

export function SignInScreen({ register = false, profileNext = false, expired = false }: {
  register?: boolean; profileNext?: boolean; expired?: boolean;
}) {
  return <main className="account-page">
    <Link className="account-home" href="/">Twiggy Genie</Link>
    <h1>{register ? "Create an account" : "Sign in"}</h1>
    {expired && <p role="status">Your session expired. Sign in again to continue.</p>}
    <AccountForm initialRegister={register} alternateHref={register ? "/sign-in" : "/register"} onSuccess={async created => {
      window.location.replace(created ? "/profile?setup=1" : profileNext ? "/profile" : "/");
    }} />
  </main>;
}

export function ProfileScreen({ initialProfile, setup }: { initialProfile: Profile; setup: boolean }) {
  const [profile, setProfile] = useState(initialProfile);
  const [saved, setSaved] = useState(false);

  return <main className="account-page">
    <Link className="account-home" href="/">Back to Twiggy Genie</Link>
    <h1>{setup && !saved ? "Set up your food preferences" : "Your profile"}</h1>
    {setup && !saved && <p>Choose what works for you. You can edit these preferences later.</p>}
    {saved && <p role="status" className="profile-saved">Preferences saved. <Link href="/">Go to Genie</Link></p>}
    <ProfileForm profile={profile} onSave={updated => { setProfile(updated); setSaved(true); }}
      onSessionEnded={() => window.location.replace("/sign-in?profile=1&expired=1")}
      onSignOut={async () => { await api("auth/logout", "POST"); window.location.replace("/"); }} />
  </main>;
}
