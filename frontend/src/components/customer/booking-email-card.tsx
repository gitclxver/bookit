"use client";

import { useState } from "react";
import { MailCheck } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { SpamNote } from "@/components/ui/auth-layout";
import type { BookingTrack } from "@/types/api";
import { TextInput } from "@/components/ui/text-input";

export default function BookingEmailCard({
  booking,
  onChange,
}: {
  booking: BookingTrack;
  onChange: (booking: BookingTrack) => void;
}) {
  const [email, setEmail] = useState("");
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const waiting = booking.email_state === "pending" && !editing;

  async function send(address?: string) {
    setPending(true);
    setMessage("");
    setError("");
    try {
      const next = await api.setBookingEmail(booking.reference, address);
      setEditing(false);
      setEmail("");
      setMessage("Link sent. It can take a minute to arrive.");
      onChange(next);
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Could not send the link. Please try again.",
      );
    } finally {
      setPending(false);
    }
  }

  if (booking.email_state === "confirmed") {
    return (
      <p className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
        <MailCheck size={18} className="shrink-0" />
        <span className="min-w-0 break-words">
          Updates for this booking go to <strong>{booking.email_hint}</strong>.
        </span>
      </p>
    );
  }

  return (
    <section className="rounded-3xl bg-blush-50 p-5 ring-1 ring-blush-200/40 sm:p-6">
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-surface text-blue-600">
            <MailCheck size={20} />
          </span>
          <div className="min-w-0">
            <h2 className="font-bold text-slate-900">
              {waiting ? "Confirm your email" : "Get updates by email"}
            </h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              {waiting ? (
                <>
                  Open the link we sent to <strong>{booking.email_hint}</strong>{" "}
                  to hear when your booking is confirmed or changes.
                </>
              ) : (
                "We will send a link to confirm it. You don't need an account."
              )}
            </p>
          </div>
        </div>

        {waiting && (
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => send()}
              className="flex-1 rounded-full bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
            >
              {pending ? "Sending..." : "Resend link"}
            </button>
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="flex-1 rounded-full bg-surface px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:text-blue-600"
            >
              Change
            </button>
          </div>
        )}
      </div>

      {!waiting && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void send(email.trim());
          }}
          className="mt-4 flex flex-col gap-2 sm:flex-row"
        >
          <div className="min-w-0 flex-1">
            <TextInput
              kind="email"
              required
              type="email"
              autoComplete="email"
              aria-label="Your email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-full border border-slate-200 bg-surface px-5 py-3 text-sm outline-none focus:border-blue-500"
            />
          </div>
          <button
            type="submit"
            disabled={pending}
            className="rounded-full bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
          >
            {pending ? "Sending..." : "Send link"}
          </button>
        </form>
      )}

      <SpamNote />

      <div aria-live="polite">
        {message && <p className="mt-3 text-sm text-emerald-700">{message}</p>}
        {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
      </div>
    </section>
  );
}
