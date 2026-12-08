"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { KeyRound } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import PublicNav from "@/components/customer/public-nav";

function ForgotPasswordContent() {
  const searchParams = useSearchParams();
  const initialRole =
    searchParams.get("role") === "customer" ? "customer" : "provider";

  const [role, setRole] = useState<"provider" | "customer">(initialRole);
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setMessage("");
    try {
      const res = await api.forgotPassword(email.trim(), role);
      setMessage(res.message);
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Could not send password reset email.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <PublicNav />
      <main className="mx-auto flex max-w-md items-center justify-center px-4 py-14">
        <div className="w-full rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
              <KeyRound size={20} />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                Reset your password
              </h1>
              <p className="text-xs text-slate-500">
                We&apos;ll email you a reset link (valid for 24 hours)
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setRole("provider")}
              className={`rounded-lg px-3 py-2 ${
                role === "provider"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500"
              }`}
            >
              Service Provider
            </button>
            <button
              type="button"
              onClick={() => setRole("customer")}
              className={`rounded-lg px-3 py-2 ${
                role === "customer"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500"
              }`}
            >
              Customer
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Account email
              </label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
              />
            </div>

            {message && (
              <p className="rounded-xl bg-emerald-50 px-4 py-3 text-xs text-emerald-700">
                {message}
              </p>
            )}
            {error && (
              <p className="rounded-xl bg-red-50 px-4 py-3 text-xs text-red-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={pending}
              className="w-full rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {pending ? "Sending..." : "Send reset link"}
            </button>
          </form>

          <div className="mt-5 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
            Remembered your password?{" "}
            <Link
              href={role === "provider" ? "/dashboard" : "/profile"}
              className="font-semibold text-blue-600 hover:underline"
            >
              Back to sign in
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading...
        </div>
      }
    >
      <ForgotPasswordContent />
    </Suspense>
  );
}
