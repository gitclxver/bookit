"use client";

import { useCallback, useEffect, useState } from "react";
import { KeyRound, Lock, LogOut, Mail, UserPlus } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import {
  bookingStatusClass,
  clock,
  formatWhen,
  money,
  paymentStatusClass,
  titleCase,
} from "@/lib/format";
import Brand from "@/components/ui/brand";
import ThemeToggle from "@/components/ui/theme-toggle";
import BrandLoader from "@/components/ui/brand-loader";
import Modal from "@/components/ui/modal";
import PasswordInput from "@/components/ui/password-input";
import type { Admin, AdminBooking, AdminUser } from "@/types/api";
import { TextInput } from "@/components/ui/text-input";

const TOKEN_KEY = "bookit_admin_token";
const PAGE_SIZE = 25;

type Tab = "provider" | "customer" | "bookings" | "admins";
type Target = {
  role: "provider" | "customer" | "admin";
  id: number;
  name: string;
};
type Listing =
  | { tab: "provider" | "customer"; items: AdminUser[]; total: number }
  | { tab: "bookings"; items: AdminBooking[]; total: number }
  | { tab: "admins"; items: Admin[]; total: number };

const field =
  "w-full rounded-xl border border-slate-200 bg-surface px-4 py-3 text-sm outline-none focus:border-blue-500";
const primary =
  "inline-flex items-center justify-center gap-2 rounded-full bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60";
const secondary =
  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200 bg-surface px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-slate-50 disabled:opacity-40";
const cell = "px-4 py-3.5 align-middle";

const errorText = (caught: unknown) =>
  caught instanceof ApiError
    ? caught.message
    : "Could not reach the BookIT API. Please try again.";

export default function AdminConsole() {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<{
    token: string;
    admin: Admin;
  } | null>(null);

  const signIn = useCallback(async (token: string) => {
    const admin = await api.adminMe(token);
    window.sessionStorage.setItem(TOKEN_KEY, token);
    setSession({ token, admin });
  }, []);

  const signOut = useCallback(() => {
    window.sessionStorage.removeItem(TOKEN_KEY);
    setSession(null);
  }, []);

  useEffect(() => {
    const saved = window.sessionStorage.getItem(TOKEN_KEY);
    Promise.resolve()
      .then(() => (saved ? signIn(saved) : undefined))
      .catch(() => window.sessionStorage.removeItem(TOKEN_KEY))
      .finally(() => setReady(true));
  }, [signIn]);

  if (!ready) return <BrandLoader />;
  if (!session) return <AdminLogin onToken={signIn} />;
  return (
    <Console token={session.token} admin={session.admin} onSignOut={signOut} />
  );
}

function AdminLogin({
  onToken,
}: {
  onToken: (token: string) => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const { access_token } = await api.adminLogin({
        email: email.trim(),
        password,
      });
      await onToken(access_token);
    } catch (caught) {
      setError(errorText(caught));
      setPending(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-blush-50 px-4 py-10">
      <form
        onSubmit={submit}
        className="w-full max-w-md rounded-[28px] bg-surface p-6 shadow-[0_24px_60px_-20px_rgba(30,18,72,.2)] sm:p-10"
      >
        <Brand />
        <h1 className="mt-8 flex items-center gap-2 text-2xl font-bold text-slate-900">
          <Lock size={20} className="text-blue-600" /> Admin sign in
        </h1>
        <label className="mt-6 block text-sm font-medium text-slate-700">
          Email
          <TextInput
            kind="email"
            required
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={`${field} mt-2`}
          />
        </label>
        <label
          htmlFor="admin-password"
          className="mb-2 mt-4 block text-sm font-medium text-slate-700"
        >
          Password
        </label>
        <PasswordInput
          id="admin-password"
          required
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
        />
        <ErrorNote text={error} />
        <button
          type="submit"
          disabled={pending}
          className={`${primary} mt-6 w-full`}
        >
          {pending ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </main>
  );
}

function ErrorNote({ text }: { text: string }) {
  if (!text) return null;
  return (
    <p
      role="alert"
      className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700"
    >
      {text}
    </p>
  );
}

function Console({
  token,
  admin,
  onSignOut,
}: {
  token: string;
  admin: Admin;
  onSignOut: () => void;
}) {
  const [tab, setTab] = useState<Tab>("provider");
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [reload, setReload] = useState(0);
  const [listing, setListing] = useState<Listing | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [target, setTarget] = useState<Target | null>(null);
  const [adding, setAdding] = useState(false);
  const [sendingId, setSendingId] = useState<number | null>(null);

  const tabs: { id: Tab; label: string }[] = [
    { id: "provider", label: "Providers" },
    { id: "customer", label: "Customers" },
    { id: "bookings", label: "Bookings" },
  ];
  if (admin.is_super) tabs.push({ id: "admins", label: "Admins" });

  useEffect(() => {
    let active = true;
    const load = async (): Promise<Listing> => {
      if (tab === "admins") {
        const items = await api.admins(token);
        return { tab, items, total: items.length };
      }
      if (tab === "bookings")
        return { tab, ...(await api.adminBookings(token, query, offset)) };
      return { tab, ...(await api.adminUsers(token, tab, query, offset)) };
    };
    const id = setTimeout(() => {
      load()
        .then((next) => {
          if (!active) return;
          setListing(next);
          setError("");
        })
        .catch((caught) => {
          if (!active) return;
          if (caught instanceof ApiError && caught.status === 401) onSignOut();
          else setError(errorText(caught));
        });
    }, 200);
    return () => {
      active = false;
      clearTimeout(id);
    };
  }, [token, tab, query, offset, reload, onSignOut]);

  function openTab(next: Tab) {
    setTab(next);
    setQuery("");
    setOffset(0);
    setError("");
    setMessage("");
  }

  async function sendReset(role: "provider" | "customer", user: AdminUser) {
    setSendingId(user.id);
    setError("");
    setMessage("");
    try {
      await api.adminSendResetLink(token, role, user.id);
      setMessage(`Reset link requested for ${user.name}.`);
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setSendingId(null);
    }
  }

  const current = listing?.tab === tab ? listing : null;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Brand href="/admin" />
          <div className="flex min-w-0 items-center gap-3">
            <p className="hidden truncate text-xs text-slate-500 sm:block">
              {admin.email} · {admin.is_super ? "Super admin" : "Admin"}
            </p>
            <ThemeToggle />
            <button type="button" onClick={onSignOut} className={secondary}>
              <LogOut size={14} /> Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex overflow-x-auto rounded-full border border-slate-200 bg-surface p-1">
            {tabs.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={tab === id}
                onClick={() => openTab(id)}
                className={`rounded-full px-4 py-2.5 text-sm font-semibold transition ${tab === id ? "bg-blue-600 text-white" : "text-slate-600 hover:text-slate-900"}`}
              >
                {label}
              </button>
            ))}
          </div>
          {tab === "admins" ? (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className={primary}
            >
              <UserPlus size={16} /> New admin
            </button>
          ) : (
            <input
              type="search"
              aria-label="Search"
              maxLength={120}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setOffset(0);
              }}
              placeholder={
                tab === "bookings"
                  ? "Search provider, customer or service"
                  : "Search name or email"
              }
              className={`${field} lg:max-w-xs`}
            />
          )}
        </div>

        {tab === "bookings" && (
          <p className="mt-4 text-xs text-slate-500">
            View only. Bookings cannot be opened or changed here.
          </p>
        )}
        {message && (
          <p
            role="status"
            className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
          >
            {message}
          </p>
        )}
        <ErrorNote text={error} />

        {!current ? (
          !error && <BrandLoader inline />
        ) : current.items.length === 0 ? (
          <p className="mt-6 rounded-3xl border border-dashed border-slate-300 bg-surface p-10 text-center text-sm text-slate-500">
            Nothing to show.
          </p>
        ) : (
          <div className="mt-6 overflow-x-auto rounded-3xl border border-slate-200 bg-surface">
            {current.tab === "bookings" ? (
              <Table
                head={["Appointment", "Provider", "Customer", "Total", "Status"]}
              >
                {current.items.map((item) => (
                  <tr key={item.id}>
                    <td className={cell}>
                      <strong className="block text-slate-900">
                        {item.service_name}
                      </strong>
                      <span className="text-xs text-slate-500">
                        {item.date} at {clock(item.start_time)} (
                        {item.duration_minutes} min)
                      </span>
                    </td>
                    <td className={cell}>{item.provider_name}</td>
                    <td className={cell}>{item.customer_name}</td>
                    <td className={cell}>
                      {money(item.total_price, item.currency)}
                    </td>
                    <td className={cell}>
                      <span className="flex flex-wrap gap-1.5 text-xs font-semibold">
                        <span
                          className={`rounded-full px-2.5 py-1 ${bookingStatusClass(item.status)}`}
                        >
                          {titleCase(item.status)}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-1 ${paymentStatusClass(item.payment_status)}`}
                        >
                          {titleCase(item.payment_status)}
                        </span>
                      </span>
                    </td>
                  </tr>
                ))}
              </Table>
            ) : current.tab === "admins" ? (
              <Table head={["Name", "Role", "Added", "Password"]}>
                {current.items.map((item) => (
                  <tr key={item.id}>
                    <td className={cell}>
                      <strong className="block text-slate-900">
                        {item.name}
                      </strong>
                      <span className="text-xs text-slate-500">
                        {item.email}
                      </span>
                    </td>
                    <td className={cell}>
                      {item.is_super ? "Super admin" : "Admin"}
                    </td>
                    <td className={cell}>{formatWhen(item.created_at)}</td>
                    <td className={cell}>
                      <button
                        type="button"
                        onClick={() =>
                          setTarget({
                            role: "admin",
                            id: item.id,
                            name: item.name,
                          })
                        }
                        className={secondary}
                      >
                        <KeyRound size={14} /> Set password
                      </button>
                    </td>
                  </tr>
                ))}
              </Table>
            ) : (
              <Table
                head={[
                  "Name",
                  "Contact",
                  "Email status",
                  "Joined",
                  ...(admin.is_super ? ["Password"] : []),
                ]}
              >
                {current.items.map((item) => (
                  <tr key={item.id}>
                    <td className={cell}>
                      <strong className="block text-slate-900">
                        {item.name}
                      </strong>
                      {item.username && (
                        <span className="text-xs text-slate-500">
                          @{item.username}
                        </span>
                      )}
                    </td>
                    <td className={cell}>
                      <span className="block">{item.email}</span>
                      <span className="text-xs text-slate-500">
                        {item.phone}
                      </span>
                    </td>
                    <td className={cell}>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.email_verified ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}
                      >
                        {item.email_verified ? "Verified" : "Unverified"}
                      </span>
                      {!item.is_active && (
                        <span className="ml-1.5 text-xs text-slate-500">
                          Inactive
                        </span>
                      )}
                    </td>
                    <td className={cell}>{formatWhen(item.created_at)}</td>
                    {admin.is_super && (
                      <td className={cell}>
                        <span className="flex gap-2">
                          <button
                            type="button"
                            disabled={sendingId !== null || !item.is_active}
                            onClick={() => sendReset(current.tab, item)}
                            className={secondary}
                          >
                            <Mail size={14} /> Send reset link
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setTarget({
                                role: current.tab,
                                id: item.id,
                                name: item.name,
                              })
                            }
                            className={secondary}
                          >
                            <KeyRound size={14} /> Set password
                          </button>
                        </span>
                      </td>
                    )}
                  </tr>
                ))}
              </Table>
            )}
          </div>
        )}

        {current && current.tab !== "admins" && current.total > 0 && (
          <div className="mt-4 flex items-center justify-between gap-3 text-xs text-slate-500">
            <span>
              {Math.min(offset + 1, current.total)} to{" "}
              {Math.min(offset + PAGE_SIZE, current.total)} of {current.total}
            </span>
            <span className="flex gap-2">
              <button
                type="button"
                disabled={offset === 0}
                onClick={() => setOffset((v) => Math.max(0, v - PAGE_SIZE))}
                className={secondary}
              >
                Previous
              </button>
              <button
                type="button"
                disabled={offset + PAGE_SIZE >= current.total}
                onClick={() => setOffset((v) => v + PAGE_SIZE)}
                className={secondary}
              >
                Next
              </button>
            </span>
          </div>
        )}
      </main>

      {target && (
        <SetPasswordDialog
          token={token}
          target={target}
          onClose={() => setTarget(null)}
          onDone={() => {
            setMessage(`New password set for ${target.name}.`);
            setTarget(null);
          }}
        />
      )}
      {adding && (
        <NewAdminDialog
          token={token}
          onClose={() => setAdding(false)}
          onDone={(created) => {
            setMessage(`${created.name} can now sign in as an admin.`);
            setAdding(false);
            setReload((v) => v + 1);
          }}
        />
      )}
    </div>
  );
}

function Table({
  head,
  children,
}: {
  head: string[];
  children: React.ReactNode;
}) {
  return (
    <table className="w-full min-w-[760px] text-left text-sm text-slate-600">
      <thead className="bg-slate-50 text-xs font-semibold text-slate-500">
        <tr>
          {head.map((label) => (
            <th key={label} scope="col" className="px-4 py-3">
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">{children}</tbody>
    </table>
  );
}

function SetPasswordDialog({
  token,
  target,
  onClose,
  onDone,
}: {
  token: string;
  target: Target;
  onClose: () => void;
  onDone: () => void;
}) {
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const minLength = target.role === "admin" ? 12 : 8;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      await api.adminSetPassword(token, target.role, target.id, password);
      onDone();
    } catch (caught) {
      setError(errorText(caught));
      setPending(false);
    }
  }

  return (
    <Modal
      open
      size="md"
      icon={KeyRound}
      title="Set a new password"
      subtitle={`Replaces the current password for ${target.name}.`}
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <label
          htmlFor="new-password"
          className="mb-2 block text-sm font-medium text-slate-700"
        >
          New password ({minLength} characters or more)
        </label>
        <PasswordInput
          id="new-password"
          required
          minLength={minLength}
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
        />
        <ErrorNote text={error} />
        <button type="submit" disabled={pending} className={`${primary} mt-5`}>
          {pending ? "Saving..." : "Set password"}
        </button>
      </form>
    </Modal>
  );
}

function NewAdminDialog({
  token,
  onClose,
  onDone,
}: {
  token: string;
  onClose: () => void;
  onDone: (admin: Admin) => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSuper, setIsSuper] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      onDone(
        await api.createAdmin(token, {
          name: name.trim(),
          email: email.trim(),
          password,
          is_super: isSuper,
        }),
      );
    } catch (caught) {
      setError(errorText(caught));
      setPending(false);
    }
  }

  return (
    <Modal
      open
      size="md"
      icon={UserPlus}
      title="New admin"
      subtitle="Admins can view users and bookings."
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm font-medium text-slate-700">
          Name
          <TextInput
            kind="name"
            required
            minLength={2}
            maxLength={120}
            autoComplete="off"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={`${field} mt-2`}
          />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Email
          <TextInput
            kind="email"
            required
            type="email"
            autoComplete="off"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={`${field} mt-2`}
          />
        </label>
        <div>
          <label
            htmlFor="admin-new-password"
            className="mb-2 block text-sm font-medium text-slate-700"
          >
            Password (12 characters or more)
          </label>
          <PasswordInput
            id="admin-new-password"
            required
            minLength={12}
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
          />
        </div>
        <label className="flex items-start gap-3 rounded-2xl bg-slate-50 p-4 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={isSuper}
            onChange={(event) => setIsSuper(event.target.checked)}
            className="mt-0.5 h-4 w-4 accent-blue-600"
          />
          <span>
            <strong className="block text-slate-900">Super admin</strong>
            Can also change passwords and add other admins.
          </span>
        </label>
        <ErrorNote text={error} />
        <button type="submit" disabled={pending} className={primary}>
          {pending ? "Creating..." : "Create admin"}
        </button>
      </form>
    </Modal>
  );
}
