"use client";

import { useId, useState, type FormEvent } from "react";
import Link from "next/link";
import { api, ApiError, deliveryLocation, type Profile } from "./genie-api";
import { Button, ErrorState, Input } from "./ui";
import { Icon } from "./icon";

export const SUPPORTED_CITIES = ["Bengaluru", "Chennai", "Delhi", "Hyderabad", "Mumbai", "Pune"];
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

export function ProfileForm({ profile, onSave, onSignOut, onSessionEnded, onChangeLocation, disabled = false }: {
  profile: Profile; onSave: (profile: Profile) => void; onSignOut: () => Promise<void>;
  onSessionEnded: () => void; onChangeLocation?: () => void; disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [locating, setLocating] = useState(false);
  const [city, setCity] = useState(profile.city);
  const [location, setLocation] = useState({ latitude: profile.latitude, longitude: profile.longitude });
  const fields = useId();
  const savedAllergens = profile.allergens.filter(value => !allergens.some(([key]) => key === value));
  const unavailable = busy || disabled || locating;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || disabled || locating) return;
    const data = new FormData(event.currentTarget);
    const budgetInput = data.get("budget");
    const budget = budgetInput === "" ? null : Number(budgetInput);
    const paise = budget === null ? null : Math.round(budget * 100);
    if (paise !== null && (!Number.isSafeInteger(paise) || paise < 1)) {
      setError("Enter a positive budget with up to two decimal places.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const updated = await api<Profile>("profile", "PUT", {
        city: data.get("city"), diet: data.get("diet"),
        ...(onChangeLocation ? { latitude: profile.latitude, longitude: profile.longitude } : location),
        budget_paise: paise,
        allergens: data.getAll("allergen"),
      });
      onSave(updated);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) onSessionEnded();
      else setError(cause instanceof Error ? cause.message : "Could not save preferences.");
    } finally { setBusy(false); }
  }

  async function requestLocation() {
    setLocating(true);
    setError("");
    try {
      setLocation(await deliveryLocation());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not get your location.");
    } finally {
      setLocating(false);
    }
  }

  return <form className="settings-form profile-settings-form" onSubmit={submit} aria-busy={busy}>
    <section className="profile-settings-section" aria-labelledby={`${fields}-location-title`}>
      <h3 id={`${fields}-location-title`}><span><Icon name="location" size={17} /></span>Delivery location</h3>
      {onChangeLocation ? <>
        <input type="hidden" name="city" value={profile.city} />
        <div className="profile-location-card">
          <span className="profile-location-mark"><Icon name="location" size={19} /></span>
          <div className="profile-location-copy"><small>Delivering to</small><strong>{profile.city || "Choose a city"}</strong>
            <p>{profile.latitude !== null && profile.longitude !== null ? "Precise delivery location saved" : "City selected; precise location can be added when needed"}</p>
          </div>
          <Button className="profile-location-change" disabled={unavailable} onClick={onChangeLocation}>Change</Button>
        </div>
      </> : <>
        <label className="profile-city-label" htmlFor={`${fields}-city`}>Delivery city</label>
        <select id={`${fields}-city`} className="input" name="city" value={city} disabled={unavailable} onChange={event => {
          setCity(event.target.value);
          setLocation({ latitude: null, longitude: null });
        }}>
          <option value="">Choose a city</option>
          {profile.city && !SUPPORTED_CITIES.includes(profile.city) && <option value={profile.city}>{profile.city} (saved)</option>}
          {SUPPORTED_CITIES.map(city => <option key={city} value={city}>{city}</option>)}
        </select>
        <Button className="profile-location-change" disabled={unavailable} onClick={() => void requestLocation()}>
          <Icon name="location" size={16} />{locating ? "Getting location..." : "Use my location"}
        </Button>
        <small className="profile-location-hint" role="status">{location.latitude !== null && location.longitude !== null
          ? "Delivery location selected. Save preferences to keep it."
          : "Share your location to estimate delivery times."}</small>
      </>}
    </section>

    <section className="profile-settings-section" aria-labelledby={`${fields}-diet-title`}>
      <h3 id={`${fields}-diet-title`}><span><Icon name="leaf" size={17} /></span>Diet preferences</h3>
      <fieldset className="profile-diet" disabled={unavailable}>
        <legend className="profile-sr-only">Choose a dietary preference</legend>
        {[["any", "Any diet"], ["vegetarian", "Vegetarian"], ["jain", "Jain"]].map(([value, label]) =>
          <label key={value}><input type="radio" name="diet" value={value} defaultChecked={profile.diet === value} />
            <span>{label}</span></label>)}
      </fieldset>
    </section>

    <section className="profile-settings-section" aria-labelledby={`${fields}-allergy-title`}>
      <h3 id={`${fields}-allergy-title`}><span><Icon name="safety" size={17} /></span>Food allergies</h3>
      <p className="profile-section-copy">Selected allergies stay active as safety restrictions for recommendations and orders.</p>
      <fieldset className="profile-allergens" disabled={unavailable}>
        <legend className="profile-sr-only">Known food allergies</legend>
        <div className="allergen-choices">
          {[...allergens, ...savedAllergens.map(value => [value, `${value} (saved)`])].map(([value, label]) =>
            <label key={value}><input type="checkbox" name="allergen" value={value}
              defaultChecked={profile.allergens.includes(value)} /><span>{label}</span></label>)}
        </div>
      </fieldset>
    </section>

    <section className="profile-settings-section profile-budget-section" aria-labelledby={`${fields}-budget-title`}>
      <h3 id={`${fields}-budget-title`}><span><Icon name="wallet" size={17} /></span>Meal budget</h3>
      <label className="profile-budget-label" htmlFor={`${fields}-budget`}>Budget per order</label>
      <div className="profile-budget-input"><span aria-hidden="true">₹</span><Input id={`${fields}-budget`} name="budget" type="number"
        min=".01" step=".01" disabled={unavailable} aria-describedby={`${fields}-budget-help`}
        defaultValue={profile.budget_paise === null ? "" : profile.budget_paise / 100} /></div>
      <small id={`${fields}-budget-help`}>Optional. Leave this empty if you do not have a preferred spend.</small>
    </section>

    <footer className="profile-form-footer">
      {error && <ErrorState message={error} />}
      <Button className="action profile-save" type="submit" disabled={unavailable}>
        {busy ? "Saving preferences..." : "Save Preferences"}
      </Button>
      <div className="profile-signout">
        <p>Account access</p>
        <Button className="profile-signout-button" disabled={unavailable} onClick={async () => {
          setBusy(true);
          setError("");
          try { await onSignOut(); } catch { setError("Could not sign out. Try again."); } finally { setBusy(false); }
        }}>Sign Out</Button>
      </div>
    </footer>
  </form>;
}
