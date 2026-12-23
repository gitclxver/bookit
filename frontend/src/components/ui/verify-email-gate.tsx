"use client";

import { useEffect, useState } from "react";
import { LogIn, Mail, MailCheck } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { EMAIL_VERIFIED_KEY } from "@/lib/email-verified";
import AuthLayout from "@/components/ui/auth-layout";
import { TextInput } from "@/components/ui/text-input";

const POLL_MS = 5000;

export default function VerifyEmailGate({
  role,
  email: currentEmail,
  onCheck,
  onChangeEmail,
  onSignOut,
}: {
  role: "provider" | "customer";
  email: string;
  onCheck: () => Promise<void>;
  onChangeEmail: (email: string) => Promise<void>;
  onSignOut: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [email, setEmail] = useState("");

  useEffect(() => {
    let checking = false;
    const check = async () => {
      if (checking) return;
      checking = true;
      try {
        await onCheck();
      } catch {
      } finally {
        checking = false;
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === EMAIL_VERIFIED_KEY) void check();
    };
    const id = window.setInterval(check, POLL_MS);
    window.addEventListener("focus", check);
    window.addEventListener("storage", onStorage);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", check);
      window.removeEventListener("storage", onStorage);
    };
  }, [onCheck]);

  async function run(action: () => Promise<string>) {
    setPending(true);
    setMessage("");
    setError("");
    try {
      setMessage(await action());
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Could not reach the BookIT API. Please try again.",
      );
    } finally {
      setPending(false);
    }
  }

  function resend() {
    return run(async () => {
      await api.requestVerification(currentEmail, role);
      return "A new link is on its way.";
    });
  }

  function changeEmail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = email.trim().toLowerCase();
    if (next === currentEmail.toLowerCase()) {
      setEditing(false);
      return;
    }
    void run(async () => {
      await onChangeEmail(next);
      setEditing(false);
      return "Email updated. We sent a link to the new address.";
    });
  }

  return (
    <AuthLayout
      eyebrow="Almost there"
      heading="One quick check, then you are in."
      points={[
        { Icon: Mail, text: "Open the email we sent" },
        { Icon: MailCheck, text: "Follow the link inside" },
        { Icon: LogIn, text: "Your account opens" },
      ]}
      centered
      customerSignedIn={role === "customer"}
    >
      <div className="text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
          <MailCheck size={28} />
        </span>
        <h1 className="mt-5 text-2xl font-bold text-slate-900">
          Check your email
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Open the link we sent to{" "}
          <strong className="break-all">{currentEmail}</strong>. Your{" "}
          {role === "provider" ? "dashboard" : "profile"} opens here as soon as you
          do.
        </p>
        <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Can&apos;t find it? Check your spam or junk folder.
        </p>

        <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-600">
          <span className="h-2 w-2 animate-pulse rounded-full bg-blue-600" />
          Waiting for confirmation
        </p>

        <div aria-live="polite">
          {message && (
            <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
              {message}
            </p>
          )}
          {error && (
            <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </p>
          )}
        </div>

        {editing ? (
          <form onSubmit={changeEmail} className="mt-6 space-y-3 text-left">
            <label className="block text-sm font-medium text-slate-700">
              Correct email
              <TextInput
                kind="email"
                required
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
              />
            </label>
            <button
              type="submit"
              disabled={pending}
              className="w-full rounded-full bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {pending ? "Please wait..." : "Update and send link"}
            </button>
          </form>
        ) : (
          <button
            type="button"
            disabled={pending}
            onClick={resend}
            className="mt-6 w-full rounded-full bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {pending ? "Sending..." : "Resend link"}
          </button>
        )}

        <div className="mt-5 flex items-center justify-between text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setEmail(currentEmail);
              setEditing((value) => !value);
            }}
            className="py-2 text-blue-600 hover:underline"
          >
            {editing ? "Keep this email" : "Wrong email?"}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="py-2 text-slate-500 hover:underline"
          >
            Sign out
          </button>
        </div>
      </div>
    </AuthLayout>
  );
}
