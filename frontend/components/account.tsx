"use client";

import { useId, useState, type FormEvent } from "react";
import Link from "next/link";
import { api, ApiError, type Profile } from "./genie-api";
import { Button, ErrorState, Input } from "./ui";

const cities = ["Bengaluru", "Chennai", "Delhi", "Hyderabad", "Mumbai", "Pune"];
const allergens = [
  ["dairy", "Dairy"], ["egg", "Egg"], ["gluten", "Gluten"], ["peanut", "Peanuts"],
  ["shellfish", "Shellfish"], ["soy", "Soy"], ["tree_nut", "Tree nuts"],
];

export function AccountForm({ onSuccess, initialRegister = false, alternateHref }: {
  onSuccess: (registered: boolean) => Promise<void>; initialRegister?: boolean; alternateHref?: string;
}) {
  const [register, setRegister] = useState(initialRegister);
  const [showPassword, setShowPassword] = useState(false);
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
      await onSuccess(register);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) setError("That email and password didn’t match. Try again.");
      else if (cause instanceof ApiError && cause.status === 409) setError("That email is already registered. Sign in with it instead.");
      else setError(cause instanceof Error ? cause.message : "Could not reach your account. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return <form className="settings-form" onSubmit={submit} aria-busy={busy}>
    <p className="account-intro">{register ? "Create an account to save your delivery and food preferences." :
      "Sign in to pick up your cart and saved preferences."}</p>
    <label>Email <Input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
    <div className="password-field">
      <label>Password <Input name="password" type={showPassword ? "text" : "password"}
        autoComplete={register ? "new-password" : "current-password"} minLength={12} maxLength={128} required /></label>
      <Button className="password-toggle" onClick={() => setShowPassword(!showPassword)}>
        {showPassword ? "Hide password" : "Show password"}
      </Button>
    </div>
    {register && <small>Use at least 12 characters.</small>}
    {error && <ErrorState message={error} />}
    <Button className="action" type="submit" disabled={busy}>{busy ? "Working…" : register ? "Create account" : "Sign in"}</Button>
    {alternateHref ? <Link className="button account-alternate" href={alternateHref}>
      {register ? "Use an existing account" : "Create an account"}
    </Link> : <Button disabled={busy} onClick={() => { setRegister(!register); setShowPassword(false); setError(""); }}>
      {register ? "Use an existing account" : "Create an account"}
    </Button>}
  </form>;
}

export function ProfileForm({ profile, onSave, onSignOut, onSessionEnded, disabled = false }: {
  profile: Profile; onSave: (profile: Profile) => void; onSignOut: () => Promise<void>;
  onSessionEnded: () => void; disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [city, setCity] = useState(profile.city);
  const [latitudeText, setLatitude] = useState(String(profile.latitude ?? ""));
  const [longitudeText, setLongitude] = useState(String(profile.longitude ?? ""));
  const fields = useId();
  const savedAllergens = profile.allergens.filter(value => !allergens.some(([key]) => key === value));
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || disabled) return;
    const data = new FormData(event.currentTarget);
    const number = (key: string) => data.get(key) === "" ? null : Number(data.get(key));
    const latitude = number("latitude");
    const longitude = number("longitude");
    if ((latitude === null) !== (longitude === null)) {
      setError("Enter both coordinates or leave both blank.");
      return;
    }
    const budget = number("budget");
    const paise = budget === null ? null : Math.round(budget * 100);
    if (paise !== null && (!Number.isSafeInteger(paise) || paise < 1)) {
      setError("Enter a positive budget with up to two decimal places.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const updated = await api<Profile>("profile", "PUT", {
        city: data.get("city"), diet: data.get("diet"), latitude, longitude,
        budget_paise: paise,
        allergens: data.getAll("allergen"),
      });
      onSave(updated);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) onSessionEnded();
      else setError(cause instanceof Error ? cause.message : "Could not save preferences.");
    } finally { setBusy(false); }
  }

  return <form className="settings-form" onSubmit={submit} aria-busy={busy}>
    <div className="settings-field"><label htmlFor={`${fields}-city`}>Delivery city</label>
    <select id={`${fields}-city`} className="input" name="city" value={city} onChange={event => {
      setCity(event.target.value);
      setLatitude("");
      setLongitude("");
    }}>
      <option value="">Choose a city</option>
      {profile.city && !cities.includes(profile.city) && <option value={profile.city}>{profile.city} (saved)</option>}
      {cities.map(city => <option key={city}>{city}</option>)}
    </select></div>
    <div className="settings-field"><label htmlFor={`${fields}-diet`}>Diet</label>
    <select id={`${fields}-diet`} className="input" name="diet" defaultValue={profile.diet}>
      <option value="any">Any diet</option><option value="vegetarian">Vegetarian</option><option value="jain">Jain</option>
    </select></div>
    <fieldset className="profile-allergens">
      <legend>Known food allergies</legend>
      <p>Genie uses these as safety restrictions for recommendations and orders.</p>
      <div className="allergen-choices">
        {[...allergens, ...savedAllergens.map(value => [value, `${value} (saved)`])].map(([value, label]) =>
          <label key={value}><input type="checkbox" name="allergen" value={value}
            defaultChecked={profile.allergens.includes(value)} />{label}</label>)}
      </div>
    </fieldset>
    <label>Meal budget in rupees <Input name="budget" type="number" min=".01" step=".01"
      defaultValue={profile.budget_paise === null ? "" : profile.budget_paise / 100} /></label>
    <div className="coordinates">
      <label>Latitude <Input name="latitude" type="number" min="-90" max="90" step="any"
        value={latitudeText} onChange={event => setLatitude(event.target.value)} /></label>
      <label>Longitude <Input name="longitude" type="number" min="-180" max="180" step="any"
        value={longitudeText} onChange={event => setLongitude(event.target.value)} /></label>
    </div>
    <small>Save delivery coordinates for arrival estimates and checkout.</small>
    {error && <ErrorState message={error} />}
    <Button className="action" type="submit" disabled={busy || disabled}>{busy ? "Working…" : "Save preferences"}</Button>
    <Button disabled={busy || disabled} onClick={async () => {
      setBusy(true);
      try { await onSignOut(); } catch { setError("Could not sign out. Try again."); } finally { setBusy(false); }
    }}>Sign out</Button>
  </form>;
}
