"use client";

import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/components/dashboard/auth-provider";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import CopyButton from "@/components/ui/copy-button";
import type {
  ApiHomeStatus,
  BookingRules,
  DepositType,
  HealthStatus,
  Provider,
} from "@/types/api";

const fieldClass =
  "w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10";

function BusinessProfileForm({
  provider,
  token,
  onSaved,
  onError,
  refreshProvider,
}: {
  provider: Provider;
  token: string;
  onSaved: (msg: string) => void;
  onError: (err: string) => void;
  refreshProvider: () => Promise<void>;
}) {
  const [businessName, setBusinessName] = useState(provider.business_name);
  const [username, setUsername] = useState(provider.username);
  const [email, setEmail] = useState(provider.email);
  const [phone, setPhone] = useState(provider.phone ?? "");
  const [location, setLocation] = useState(provider.location ?? "");
  const [timezone, setTimezone] = useState(provider.timezone);
  const [currency, setCurrency] = useState(provider.currency);
  const [description, setDescription] = useState(provider.description ?? "");
  const [pending, setPending] = useState(false);
  const [verifyPending, setVerifyPending] = useState(false);

  const cleanUsername = username.trim().toLowerCase();
  const cleanEmail = email.trim().toLowerCase();

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    onError("");
    onSaved("");
    try {
      const emailChanged = cleanEmail !== provider.email.toLowerCase();
      await api.updateMe(token, {
        business_name: businessName.trim(),
        username: cleanUsername,
        email: cleanEmail,
        phone: phone.trim() || null,
        location: location.trim() || null,
        timezone: timezone.trim(),
        currency: currency.trim().toUpperCase(),
        description: description.trim() || null,
      });
      await refreshProvider();
      onSaved(
        emailChanged
          ? "Profile saved. Please confirm your new email address using the verification link sent to it."
          : "Profile saved.",
      );
    } catch (caught) {
      onError(
        caught instanceof ApiError
          ? caught.message
          : "Could not save the profile.",
      );
    } finally {
      setPending(false);
    }
  }

  async function resendVerification() {
    setVerifyPending(true);
    onError("");
    onSaved("");
    try {
      const res = await api.requestVerification(provider.email, "provider");
      onSaved(res.message);
    } catch (caught) {
      onError(
        caught instanceof ApiError
          ? caught.message
          : "Could not send verification email.",
      );
    } finally {
      setVerifyPending(false);
    }
  }

  return (
    <form
      onSubmit={saveProfile}
      className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-slate-900">
          Business profile
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/book/${provider.username}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            /book/{provider.username}
            <ExternalLink size={12} />
          </Link>
          <CopyButton value={`/book/${provider.username}`} label="Copy path" />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Business name
          </label>
          <input
            required
            minLength={2}
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            className={fieldClass}
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Username (public booking link)
          </label>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">
              @
            </span>
            <input
              required
              minLength={3}
              maxLength={30}
              pattern="[A-Za-z0-9_]+"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-xl border border-slate-200 py-3 pl-8 pr-4 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
            />
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Letters, numbers, and underscores. Public URL:{" "}
            <span className="font-medium text-slate-600">
              /book/{cleanUsername || "username"}
            </span>
          </p>
        </div>
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <label className="block text-sm font-medium text-slate-700">
              Account email
            </label>
            {provider.email_verified ? (
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                Verified
              </span>
            ) : (
              <button
                type="button"
                disabled={verifyPending}
                onClick={resendVerification}
                className="text-xs font-semibold text-blue-600 hover:underline disabled:opacity-50"
              >
                {verifyPending ? "Sending..." : "Send verification link"}
              </button>
            )}
          </div>
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={fieldClass}
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Phone
          </label>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className={fieldClass}
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Location
          </label>
          <input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className={fieldClass}
          />
        </div>
        <div>
          <label className="mb-2 block text-sm font-medium text-slate-700">
            Timezone
          </label>
          <input
            required
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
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
            onChange={(e) => setCurrency(e.target.value)}
            className={fieldClass}
          />
        </div>
      </div>
      <div>
        <label className="mb-2 block text-sm font-medium text-slate-700">
          Description
        </label>
        <textarea
          rows={4}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full resize-none rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
        />
      </div>
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60 sm:w-auto"
      >
        {pending ? "Saving..." : "Save profile"}
      </button>
    </form>
  );
}

export default function SettingsPage() {
  const { token, provider, refreshProvider } = useAuth();
  const [rules, setRules] = useState<BookingRules | null>(null);
  const [apiInfo, setApiInfo] = useState<ApiHomeStatus | null>(null);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [jobSecret, setJobSecret] = useState("");
  const [confirmExpiryOpen, setConfirmExpiryOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!provider || !token) return;
    let active = true;
    api
      .bookingRules(token)
      .then((next) => {
        if (active) setRules(next);
      })
      .catch((caught) => {
        if (!active) return;
        setError(
          caught instanceof ApiError
            ? caught.message
            : "Could not load booking rules.",
        );
      });
    Promise.all([api.home(), api.health()])
      .then(([homeData, healthData]) => {
        if (!active) return;
        setApiInfo(homeData);
        setHealth(healthData);
      })
      .catch(() => {
        if (!active) return;
        setApiInfo(null);
        setHealth(null);
      });
    return () => {
      active = false;
    };
  }, [provider, token]);

  async function saveRules(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || !rules) return;
    setPending(true);
    setError("");
    setMessage("");
    try {
      const updated = await api.updateBookingRules(token, {
        deposit_type: rules.deposit_type,
        deposit_percent: Number(rules.deposit_percent),
        deposit_amount:
          rules.deposit_type === "FIXED"
            ? rules.deposit_amount === null || rules.deposit_amount === ""
              ? null
              : Number(rules.deposit_amount)
            : null,
        min_notice_hours: Number(rules.min_notice_hours),
        max_advance_days: Number(rules.max_advance_days),
        payment_window_minutes: Number(rules.payment_window_minutes),
        cancellation_notice_hours: Number(rules.cancellation_notice_hours),
      });
      setRules(updated);
      setMessage("Booking rules saved.");
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Could not save booking rules.",
      );
    } finally {
      setPending(false);
    }
  }

  async function executeExpiryJob() {
    if (!jobSecret.trim()) return;
    setPending(true);
    setError("");
    setMessage("");
    try {
      const result = await api.expirePendingBookings(jobSecret.trim());
      setMessage(
        `Expired pending booking sweep complete: ${result.expired_count} booking(s) expired.`,
      );
      setJobSecret("");
      setConfirmExpiryOpen(false);
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Could not run the pending booking expiry job.",
      );
      setConfirmExpiryOpen(false);
    } finally {
      setPending(false);
    }
  }

  if (!provider || !token) {
    return <p className="text-sm text-slate-500">Loading settings...</p>;
  }

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm font-medium text-blue-600">Account</p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
          Settings
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          {provider.email} · @{provider.username}
        </p>
      </div>

      {message && (
        <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {message}
        </p>
      )}
      {error && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <BusinessProfileForm
        key={`${provider.id}-${provider.username}-${provider.email}-${provider.business_name}-${provider.currency}-${provider.timezone}`}
        provider={provider}
        token={token}
        onSaved={setMessage}
        onError={setError}
        refreshProvider={refreshProvider}
      />

      {rules && (
        <form
          onSubmit={saveRules}
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        >
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Booking rules
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              These rules control deposits, how far ahead customers can book,
              and cancellation notice.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {/* --- Deposit type toggle --- */}
            <div className="sm:col-span-2">
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Deposit type
              </label>
              <div className="flex gap-2">
                {(["PERCENT", "FIXED"] as DepositType[]).map((type) => {
                  const active = rules.deposit_type === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() =>
                        setRules({
                          ...rules,
                          deposit_type: type,
                          // Normalise the inactive field so the saved payload
                          // matches what the backend expects.
                          deposit_percent:
                            type === "PERCENT" ? rules.deposit_percent : 0,
                          deposit_amount:
                            type === "FIXED" ? rules.deposit_amount : null,
                        })
                      }
                      className={`flex-1 rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                        active
                          ? "border-blue-500 bg-blue-50 text-blue-700"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {type === "PERCENT" ? "Percentage" : "Fixed amount"}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* --- Conditional deposit value --- */}
            {rules.deposit_type === "PERCENT" ? (
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Deposit percent
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={rules.deposit_percent}
                  onChange={(e) =>
                    setRules({
                      ...rules,
                      deposit_percent: Number(e.target.value),
                    })
                  }
                  className={fieldClass}
                />
              </div>
            ) : (
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Deposit amount ({provider.currency})
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={rules.deposit_amount ?? ""}
                  onChange={(e) =>
                    setRules({
                      ...rules,
                      deposit_amount:
                        e.target.value === "" ? null : e.target.value,
                    })
                  }
                  placeholder="e.g. 50"
                  className={fieldClass}
                />
              </div>
            )}

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Minimum notice (hours)
              </label>
              <input
                type="number"
                min={0}
                value={rules.min_notice_hours}
                onChange={(e) =>
                  setRules({
                    ...rules,
                    min_notice_hours: Number(e.target.value),
                  })
                }
                className={fieldClass}
              />
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Maximum advance (days)
              </label>
              <input
                type="number"
                min={1}
                value={rules.max_advance_days}
                onChange={(e) =>
                  setRules({
                    ...rules,
                    max_advance_days: Number(e.target.value),
                  })
                }
                className={fieldClass}
              />
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Payment window (minutes)
              </label>
              <input
                type="number"
                min={1}
                value={rules.payment_window_minutes}
                onChange={(e) =>
                  setRules({
                    ...rules,
                    payment_window_minutes: Number(e.target.value),
                  })
                }
                className={fieldClass}
              />
            </div>
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Cancellation notice (hours)
              </label>
              <input
                type="number"
                min={0}
                value={rules.cancellation_notice_hours}
                onChange={(e) =>
                  setRules({
                    ...rules,
                    cancellation_notice_hours: Number(e.target.value),
                  })
                }
                className={fieldClass}
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60 sm:w-auto"
          >
            Save booking rules
          </button>
        </form>
      )}

      <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Platform status &amp; maintenance
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {apiInfo
                ? `${apiInfo.name} v${apiInfo.version} (${apiInfo.status})`
                : "API status unavailable"}
              {health ? ` · Database: ${health.database}` : ""}
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              health?.status === "healthy"
                ? "bg-emerald-50 text-emerald-700"
                : "bg-slate-100 text-slate-600"
            }`}
          >
            {health?.status === "healthy" ? "API Healthy" : "Checking API"}
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (jobSecret.trim()) setConfirmExpiryOpen(true);
          }}
          className="flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-end"
        >
          <div className="flex-1">
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Run pending booking expiry job (optional X-Job-Secret)
            </label>
            <input
              type="password"
              value={jobSecret}
              onChange={(e) => setJobSecret(e.target.value)}
              placeholder="Enter BOOKIT_JOB_SECRET to expire unpaid bookings"
              className={fieldClass}
            />
          </div>
          <button
            type="submit"
            disabled={pending || !jobSecret.trim()}
            className="w-full rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 sm:w-auto"
          >
            Expire pending bookings
          </button>
        </form>
      </section>

      <ConfirmDialog
        open={confirmExpiryOpen}
        title="Run pending booking expiry job?"
        description="This will cancel any PENDING_PAYMENT bookings whose payment window has elapsed and notify affected customers."
        confirmLabel="Run expiry job"
        tone="warning"
        pending={pending}
        onConfirm={executeExpiryJob}
        onCancel={() => setConfirmExpiryOpen(false)}
      />
    </div>
  );
}
