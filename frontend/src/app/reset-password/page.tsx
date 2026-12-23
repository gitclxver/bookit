"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, KeyRound, LogIn, Mail } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import BrandLoader from "@/components/ui/brand-loader";
import AuthLayout, {
  AuthTitle,
  Field,
  FormNote,
  PRIMARY,
} from "@/components/ui/auth-layout";
import PasswordInput from "@/components/ui/password-input";

const POINTS = [
  { Icon: Mail, text: "Open the link we email you" },
  { Icon: KeyRound, text: "Choose a new password" },
  { Icon: LogIn, text: "Sign in and carry on" },
];

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [doneRole, setDoneRole] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) {
      setError("Reset token is missing from this link.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const res = await api.resetPassword(token, password);
      setDoneRole(res.role);
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Could not reset password. The link may have expired.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthLayout
      eyebrow="Account help"
      heading="Back in within minutes."
      points={POINTS}
      centered
    >
      {doneRole ? (
        <>
          <AuthTitle
            Icon={CheckCircle2}
            label="All done"
            title="Password updated"
            text="You can now sign in with your new password."
          />
          <Link
            href={doneRole === "provider" ? "/dashboard" : "/profile"}
            className={`${PRIMARY} mt-6`}
          >
            Go to sign in
          </Link>
        </>
      ) : (
        <>
          <AuthTitle
            Icon={KeyRound}
            label="Reset password"
            title="Choose a new password"
            text="Use 8 characters or more."
          />
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <Field label="New password">
              <PasswordInput
                required
                minLength={8}
                value={password}
                onChange={setPassword}
                autoComplete="new-password"
              />
            </Field>
            <Field label="Confirm password">
              <PasswordInput
                required
                minLength={8}
                value={confirm}
                onChange={setConfirm}
                autoComplete="new-password"
              />
            </Field>
            {(error || !token) && (
              <FormNote tone="error">
                {error || "This link is incomplete. Request a new one below."}
              </FormNote>
            )}
            <button
              type="submit"
              disabled={pending || !token}
              className={PRIMARY}
            >
              {pending ? "Updating..." : "Update password"}
            </button>
          </form>
          <div className="mt-6 border-t border-slate-100 pt-5 text-center text-xs text-slate-500">
            Link not working?{" "}
            <Link
              href="/forgot-password"
              className="font-semibold text-blue-600 hover:underline"
            >
              Request a new one
            </Link>
          </div>
        </>
      )}
    </AuthLayout>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={<BrandLoader />}
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
