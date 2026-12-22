"use client";

import { useState, type FormEvent } from "react";
import { api, type Profile } from "./genie-api";
import { Button, ErrorState, Input } from "./ui";

export function AccountForm({ onSuccess }: { onSuccess: () => Promise<void> }) {
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      await api(register ? "auth/register" : "auth/login", "POST", {
        email: data.get("email"), password: data.get("password"),
      });
      form.reset();
      await onSuccess();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  return <form className="settings-form" onSubmit={submit}>
    <label>Email <Input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
    <label>Password <Input name="password" type="password" autoComplete={register ? "new-password" : "current-password"} minLength={12} maxLength={128} required /></label>
    {register && <small>Use at least 12 characters.</small>}
    {error && <ErrorState message={error} />}
    <Button className="action" type="submit" disabled={busy}>{busy ? "Working…" : register ? "Create account" : "Sign in"}</Button>
    <Button disabled={busy} onClick={() => { setRegister(!register); setError(""); }}>
      {register ? "Use an existing account" : "Create an account"}
    </Button>
  </form>;
}

export function ProfileForm({ profile, onSave, onSignOut }: {
  profile: Profile; onSave: (profile: Profile) => void; onSignOut: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const number = (key: string) => data.get(key) === "" ? null : Number(data.get(key));
    const latitude = number("latitude");
    const longitude = number("longitude");
    if ((latitude === null) !== (longitude === null)) {
      setError("Enter both coordinates or leave both blank.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const budget = number("budget");
      const updated = await api<Profile>("profile", "PUT", {
        city: data.get("city"), diet: data.get("diet"), latitude, longitude,
        budget_paise: budget === null ? null : Math.round(budget * 100),
        allergens: String(data.get("allergens")).split(",").map(value => value.trim()).filter(Boolean),
      });
      onSave(updated);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save preferences.");
    } finally { setBusy(false); }
  }

  return <form className="settings-form" onSubmit={submit}>
    <label>Delivery city <Input name="city" defaultValue={profile.city} maxLength={80} /></label>
    <label>Diet <select className="input" name="diet" defaultValue={profile.diet}>
      <option value="any">Any diet</option><option value="vegetarian">Vegetarian</option><option value="jain">Jain</option>
    </select></label>
    <label>Allergens <Input name="allergens" defaultValue={profile.allergens.join(", ")} placeholder="Peanuts, dairy" /></label>
    <label>Meal budget in rupees <Input name="budget" type="number" min=".01" step=".01"
      defaultValue={profile.budget_paise === null ? "" : profile.budget_paise / 100} /></label>
    <div className="coordinates">
      <label>Latitude <Input name="latitude" type="number" min="-90" max="90" step="any" defaultValue={profile.latitude ?? ""} /></label>
      <label>Longitude <Input name="longitude" type="number" min="-180" max="180" step="any" defaultValue={profile.longitude ?? ""} /></label>
    </div>
    <small>Save delivery coordinates for arrival estimates and checkout.</small>
    {error && <ErrorState message={error} />}
    <Button className="action" type="submit" disabled={busy}>{busy ? "Saving…" : "Save preferences"}</Button>
    <Button disabled={busy} onClick={async () => {
      setBusy(true);
      try { await onSignOut(); } catch { setError("Could not sign out. Try again."); } finally { setBusy(false); }
    }}>Sign out</Button>
  </form>;
}
