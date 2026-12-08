"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, MailCheck, ShieldAlert } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import PublicNav from "@/components/customer/public-nav";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [status, setStatus] = useState<"verifying" | "verified" | "error">(
    token ? "verifying" : "error",
  );
  const [role, setRole] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState(
    token ? "" : "No verification token was found in this link.",
  );

  useEffect(() => {
    if (!token) return;
    let active = true;
    api
      .verifyEmail(token)
      .then((res) => {
        if (!active) return;
        setRole(res.role);
        setEmail(res.email);
        setStatus("verified");
      })
      .catch((caught) => {
        if (!active) return;
        setStatus("error");
        setMessage(
          caught instanceof ApiError
            ? caught.message
            : "Could not verify this email link.",
        );
      });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="min-h-screen bg-slate-50">
      <PublicNav />
      <main className="mx-auto flex max-w-lg items-center justify-center px-4 py-16">
        <div className="w-full rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          {status === "verifying" && (
            <>
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                <MailCheck size={28} />
              </div>
              <h1 className="mt-5 text-2xl font-bold text-slate-900">
                Verifying your email...
              </h1>
              <p className="mt-2 text-sm text-slate-500">
                Please wait while we confirm your link.
              </p>
            </>
          )}

          {status === "verified" && (
            <>
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                <CheckCircle2 size={28} />
              </div>
              <h1 className="mt-5 text-2xl font-bold text-slate-900">
                Email verified
              </h1>
              <p className="mt-2 text-sm text-slate-600">
                <strong>{email}</strong> has been confirmed for your {role}{" "}
                account.
              </p>
              <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                <Link
                  href={role === "provider" ? "/dashboard" : "/profile"}
                  className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  {role === "provider"
                    ? "Open Provider Dashboard"
                    : "Open Customer Profile"}
                </Link>
              </div>
            </>
          )}

          {status === "error" && (
            <>
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                <ShieldAlert size={28} />
              </div>
              <h1 className="mt-5 text-2xl font-bold text-slate-900">
                Verification failed
              </h1>
              <p className="mt-2 text-sm text-red-700">{message}</p>
              <p className="mt-2 text-xs text-slate-500">
                Sign in to request a new confirmation email from your settings
                or profile.
              </p>
              <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                <Link
                  href="/dashboard"
                  className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Provider sign in
                </Link>
                <Link
                  href="/profile"
                  className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  Customer sign in
                </Link>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading verification...
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
