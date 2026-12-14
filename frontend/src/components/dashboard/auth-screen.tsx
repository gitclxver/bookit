"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarCheck, ArrowLeft } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/components/dashboard/auth-provider";
import PasswordInput from "@/components/ui/password-input";

const fieldClass =
  "w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500";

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
    <div className="min-h-screen bg-slate-50">
      {/* ---------- Header ---------- */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white">
              <CalendarCheck size={18} />
            </span>
            <span className="text-base font-bold text-slate-900">BookIt</span>
          </Link>
          <nav className="flex items-center gap-2 text-sm">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <ArrowLeft size={14} />
              Back to site
            </Link>
            <Link
              href="/profile"
              className="rounded-lg px-3 py-2 font-semibold text-blue-600 hover:bg-blue-50"
            >
              Customer sign in
            </Link>
          </nav>
        </div>
      </header>

      {/* ---------- Body ---------- */}
      <main className="flex items-start justify-center px-4 py-10 sm:py-14">
        <div className="w-full max-w-lg sm:max-w-4xl">
          {/* Auth card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
                <CalendarCheck size={22} />
              </div>
              <div>
                <p className="text-lg font-bold text-slate-900">BookIt</p>
                <p className="text-sm text-slate-500">Provider workspace</p>
              </div>
            </div>

            <h1 className="mt-6 text-2xl font-bold text-slate-900">
              {mode === "login" ? "Sign in" : "Create your provider account"}
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              {mode === "login"
                ? "Use the email and password registered with the BookIt API."
                : "This creates a provider account on the API and opens your dashboard."}
            </p>

            <div className="mt-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError("");
                }}
                className={`rounded-lg px-3 py-2 ${
                  mode === "login"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500"
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError("");
                }}
                className={`rounded-lg px-3 py-2 ${
                  mode === "register"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500"
                }`}
              >
                Register
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-6">
              {/* ---------- LOGIN (single column) ---------- */}
              {mode === "login" && (
                <div className="space-y-4">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Email
                    </label>
                    <input
                      required
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      className={fieldClass}
                    />
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <label className="block text-sm font-medium text-slate-700">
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
                      value={password}
                      onChange={setPassword}
                      required
                      autoComplete="current-password"
                      className={fieldClass}
                    />
                  </div>
                </div>
              )}

              {/* ---------- REGISTER (two-column on sm+, stacked on mobile) ---------- */}
              {mode === "register" && (
                <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                  {/* ---- LEFT column: account ---- */}
                  <div className="space-y-4">
                    <div>
                      <label className="mb-2 block text-sm font-medium text-slate-700">
                        Business name
                      </label>
                      <input
                        required
                        value={businessName}
                        onChange={(event) =>
                          setBusinessName(event.target.value)
                        }
                        className={fieldClass}
                      />
                    </div>
                    <div>
                      <label className="mb-2 block text-sm font-medium text-slate-700">
                        Username
                      </label>
                      <input
                        required
                        minLength={3}
                        pattern="[A-Za-z0-9_]+"
                        value={username}
                        onChange={(event) => setUsername(event.target.value)}
                        placeholder="northstar_learning"
                        className={fieldClass}
                      />
                      <p className="mt-1 text-xs text-slate-400">
                        Letters, numbers, and underscores. This is your public
                        booking URL.
                      </p>
                    </div>
                    <div>
                      <label className="mb-2 block text-sm font-medium text-slate-700">
                        Email
                      </label>
                      <input
                        required
                        type="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        className={fieldClass}
                      />
                    </div>
                    <div>
                      <label className="mb-2 block text-sm font-medium text-slate-700">
                        Password
                      </label>
                      <PasswordInput
                        value={password}
                        onChange={setPassword}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        className={fieldClass}
                      />
                    </div>
                  </div>

                  {/* ---- RIGHT column: locale, contact & description ---- */}
                  {/* Divider is a left border on sm+ only; on mobile the
                      columns are stacked so no border is shown. */}
                  <div className="space-y-4 sm:border-l sm:border-slate-200 sm:pl-6">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-2 block text-sm font-medium text-slate-700">
                          Phone
                        </label>
                        <input
                          value={phone}
                          onChange={(event) => setPhone(event.target.value)}
                          className={fieldClass}
                        />
                      </div>
                      <div>
                        <label className="mb-2 block text-sm font-medium text-slate-700">
                          Location
                        </label>
                        <input
                          value={location}
                          onChange={(event) => setLocation(event.target.value)}
                          className={fieldClass}
                        />
                      </div>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-2 block text-sm font-medium text-slate-700">
                          Timezone
                        </label>
                        <input
                          value={timezone}
                          onChange={(event) => setTimezone(event.target.value)}
                          className={fieldClass}
                        />
                      </div>
                      <div>
                        <label className="mb-2 block text-sm font-medium text-slate-700">
                          Currency
                        </label>
                        <input
                          required
                          minLength={3}
                          maxLength={3}
                          value={currency}
                          onChange={(event) => setCurrency(event.target.value)}
                          className={fieldClass}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="mb-2 block text-sm font-medium text-slate-700">
                        Description
                      </label>
                      <textarea
                        rows={6}
                        value={description}
                        onChange={(event) => setDescription(event.target.value)}
                        className="w-full resize-none rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ---------- Shared error + submit (spans both columns) ---------- */}
              {error && (
                <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={pending}
                className="mt-6 w-full rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {pending
                  ? "Please wait..."
                  : mode === "login"
                    ? "Sign in"
                    : "Create account"}
              </button>
            </form>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-5 text-xs text-slate-500">
              <Link
                href="/book"
                className="font-semibold text-blue-600 hover:underline"
              >
                Book an appointment as a guest
              </Link>
              <Link
                href="/profile"
                className="font-semibold text-slate-700 hover:underline"
              >
                Customer sign in
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
