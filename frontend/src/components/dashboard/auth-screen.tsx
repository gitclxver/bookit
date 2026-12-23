"use client";

import { useState } from "react";
import Link from "next/link";
import { Bell, Briefcase, CalendarDays, Clock, CreditCard } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/components/dashboard/auth-provider";
import AuthLayout, {
  AuthTabs,
  AuthTitle,
  Field,
  FIELD,
  FormNote,
  PRIMARY,
  SpamNote,
} from "@/components/ui/auth-layout";
import PasswordInput from "@/components/ui/password-input";
import { TextArea, TextInput } from "@/components/ui/text-input";

export default function AuthScreen() {
  const { setSession } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [timezone, setTimezone] = useState("Africa/Windhoek");
  const [currency, setCurrency] = useState("NAD");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);

    try {
      const token =
        mode === "login"
          ? await api.login({ email: email.trim(), password })
          : await api.register({
              business_name: businessName.trim(),
              username: username.trim().toLowerCase(),
              email: email.trim(),
              password,
              phone: phone.trim() || undefined,
              description: description.trim() || undefined,
              location: location.trim() || undefined,
              timezone: timezone.trim() || "Africa/Windhoek",
              currency: currency.trim().toUpperCase() || "NAD",
            });

      const provider = await api.me(token.access_token);
      setSession(token.access_token, provider);
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Could not reach the BookIt API. Start the backend and try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthLayout
      eyebrow="Provider workspace"
      heading="Run your bookings from one place."
      points={[
        { Icon: CalendarDays, text: "Take bookings online" },
        { Icon: Clock, text: "Set your own hours" },
        { Icon: CreditCard, text: "Track deposits" },
        { Icon: Bell, text: "Get booking alerts" },
      ]}
    >
      <AuthTitle
        Icon={Briefcase}
        label="Provider workspace"
        title={
          mode === "login"
            ? "Sign in to your dashboard"
            : "Create your provider account"
        }
        text={
          mode === "login"
            ? "Welcome back. Sign in to manage your bookings."
            : "We will email you a link to confirm your address before your dashboard opens."
        }
      />
      <AuthTabs
        options={[
          { id: "login", label: "Sign in" },
          { id: "register", label: "Register" },
        ]}
        value={mode}
        onChange={(next) => {
          setMode(next);
          setError("");
        }}
      />

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        {mode === "login" ? (
          <>
            <Field label="Email">
              <TextInput
                kind="email"
                required
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={FIELD}
              />
            </Field>
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="provider-password"
                  className="text-sm font-medium text-slate-700"
                >
                  Password
                </label>
                <Link
                  href="/forgot-password?role=provider"
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <PasswordInput
                id="provider-password"
                value={password}
                onChange={setPassword}
                required
                autoComplete="current-password"
              />
            </div>
          </>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Business name">
              <TextInput
                kind="text"
                required
                value={businessName}
                onChange={(event) => setBusinessName(event.target.value)}
                className={FIELD}
              />
            </Field>
            <Field
              label="Username"
              hint="Letters, numbers and underscores. Used in your booking link."
            >
              <TextInput
                kind="username"
                required
                minLength={3}
                pattern="[A-Za-z0-9_]+"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="northstar_learning"
                className={FIELD}
              />
            </Field>
            <Field label="Email">
              <TextInput
                kind="email"
                required
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={FIELD}
              />
              <SpamNote />
            </Field>
            <Field label="Password">
              <PasswordInput
                value={password}
                onChange={setPassword}
                required
                minLength={8}
                autoComplete="new-password"
              />
            </Field>
            <Field label="Phone (optional)">
              <TextInput
                kind="phone"
                type="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                className={FIELD}
              />
            </Field>
            <Field label="Location (optional)">
              <TextInput
                kind="text"
                value={location}
                onChange={(event) => setLocation(event.target.value)}
                className={FIELD}
              />
            </Field>
            <Field label="Timezone">
              <TextInput
                kind="text"
                value={timezone}
                onChange={(event) => setTimezone(event.target.value)}
                className={FIELD}
              />
            </Field>
            <Field label="Currency">
              <TextInput
                kind="currency"
                required
                minLength={3}
                maxLength={3}
                value={currency}
                onChange={(event) => setCurrency(event.target.value)}
                className={FIELD}
              />
            </Field>
            <Field label="Description (optional)" className="sm:col-span-2">
              <TextArea
                rows={3}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                className={`${FIELD} resize-none`}
              />
            </Field>
          </div>
        )}

        {error && <FormNote tone="error">{error}</FormNote>}

        <button type="submit" disabled={pending} className={PRIMARY}>
          {pending
            ? "Please wait..."
            : mode === "login"
              ? "Sign in"
              : "Create provider account"}
        </button>
      </form>

      <div className="mt-6 border-t border-slate-100 pt-5 text-center text-xs text-slate-500">
        Not a provider?{" "}
        <Link
          href="/profile"
          className="font-semibold text-blue-600 hover:underline"
        >
          Go to customer sign in
        </Link>
      </div>
    </AuthLayout>
  );
}
