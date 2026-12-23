"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { KeyRound, LogIn, Mail } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import BrandLoader from "@/components/ui/brand-loader";
import AuthLayout, {
  AuthTabs,
  AuthTitle,
  Field,
  FIELD,
  FormNote,
  PRIMARY,
  SpamNote,
} from "@/components/ui/auth-layout";
import { TextInput } from "@/components/ui/text-input";

const POINTS = [
  { Icon: Mail, text: "Open the link we email you" },
  { Icon: KeyRound, text: "Choose a new password" },
  { Icon: LogIn, text: "Sign in and carry on" },
];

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
    <AuthLayout
      eyebrow="Account help"
      heading="Back in within minutes."
      points={POINTS}
      centered
    >
      <AuthTitle
        Icon={KeyRound}
        label="Forgot password"
        title="Reset your password"
        text="Enter your account email and we will send you a reset link. It works for 24 hours."
      />
      <AuthTabs
        options={[
          { id: "customer", label: "Customer" },
          { id: "provider", label: "Provider" },
        ]}
        value={role}
        onChange={setRole}
      />

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <Field label="Account email">
          <TextInput
            kind="email"
            required
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className={FIELD}
          />
          <SpamNote />
        </Field>
        {message && <FormNote tone="success">{message}</FormNote>}
        {error && <FormNote tone="error">{error}</FormNote>}
        <button type="submit" disabled={pending} className={PRIMARY}>
          {pending ? "Sending..." : "Send reset link"}
        </button>
      </form>

      <div className="mt-6 border-t border-slate-100 pt-5 text-center text-xs text-slate-500">
        Remembered your password?{" "}
        <Link
          href={role === "provider" ? "/dashboard" : "/profile"}
          className="font-semibold text-blue-600 hover:underline"
        >
          Back to sign in
        </Link>
      </div>
    </AuthLayout>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense
      fallback={<BrandLoader />}
    >
      <ForgotPasswordContent />
    </Suspense>
  );
}
