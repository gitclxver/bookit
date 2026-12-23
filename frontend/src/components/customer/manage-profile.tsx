"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import {
  Field,
  FIELD,
  FormNote,
  SpamNote,
} from "@/components/ui/auth-layout";
import BrandLoader from "@/components/ui/brand-loader";
import PasswordInput from "@/components/ui/password-input";
import type { CustomerProfileHint, CustomerUpdate } from "@/types/api";
import { TextInput } from "@/components/ui/text-input";

type Note = { tone: "error" | "success"; text: string } | null;

const CARD =
  "rounded-3xl border border-slate-200 bg-surface p-5 shadow-sm sm:p-7";
const SAVE =
  "w-full rounded-full bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60 sm:w-auto";

const problem = (caught: unknown) =>
  caught instanceof ApiError
    ? caught.message
    : "Could not reach the BookIT API. Please try again.";

export default function ManageProfile({
  token,
  onSaved,
}: {
  token: string;
  onSaved: (account: CustomerProfileHint, newToken: string | null) => void;
}) {
  const [account, setAccount] = useState<CustomerProfileHint | null>(null);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let active = true;
    const load = () => {
      api
        .customerMe(token)
        .then((next) => {
          if (!active) return;
          setAccount(next);
          setLoadError("");
        })
        .catch((caught) => {
          if (active) setLoadError(problem(caught));
        });
    };
    load();
    window.addEventListener("focus", load);
    return () => {
      active = false;
      window.removeEventListener("focus", load);
    };
  }, [token]);

  if (!account) {
    return loadError ? (
      <FormNote tone="error">{loadError}</FormNote>
    ) : (
      <BrandLoader inline />
    );
  }

  async function save(changes: CustomerUpdate) {
    const { access_token, ...next } = await api.updateCustomer(token, changes);
    setAccount(next);
    onSaved(next, access_token);
    return next;
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <DetailsForm account={account} save={save} />
      <PasswordForm save={save} />
    </div>
  );
}

function DetailsForm({
  account,
  save,
}: {
  account: CustomerProfileHint;
  save: (changes: CustomerUpdate) => Promise<CustomerProfileHint>;
}) {
  const [firstName, setFirstName] = useState(account.first_name ?? "");
  const [lastName, setLastName] = useState(account.last_name ?? "");
  const [phone, setPhone] = useState(account.phone ?? "");
  const [email, setEmail] = useState(account.email);
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [note, setNote] = useState<Note>(null);

  const emailChanged =
    email.trim().toLowerCase() !== account.email.toLowerCase();

  async function run(action: () => Promise<string>) {
    setPending(true);
    setNote(null);
    try {
      setNote({ tone: "success", text: await action() });
    } catch (caught) {
      setNote({ tone: "error", text: problem(caught) });
    } finally {
      setPending(false);
    }
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(async () => {
      const next = await save({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        phone: phone.trim() || null,
        ...(emailChanged
          ? { email: email.trim(), current_password: password }
          : {}),
      });
      setEmail(next.email);
      setPassword("");
      return emailChanged && !next.email_verified
        ? `Saved. We sent a link to ${next.email} to confirm it.`
        : "Your profile is saved.";
    });
  }

  return (
    <form onSubmit={submit} className={`${CARD} space-y-4`}>
      <h2 className="text-lg font-bold text-slate-900">Your details</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First name">
          <TextInput
            kind="name"
            required
            maxLength={80}
            autoComplete="given-name"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            className={FIELD}
          />
        </Field>
        <Field label="Last name">
          <TextInput
            kind="name"
            required
            maxLength={80}
            autoComplete="family-name"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            className={FIELD}
          />
        </Field>
      </div>
      <Field label="Phone (optional)">
        <TextInput
          kind="phone"
          type="tel"
          maxLength={40}
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className={FIELD}
        />
      </Field>
      <div>
        <Field label="Email">
          <TextInput
            kind="email"
            required
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={FIELD}
          />
        </Field>
        <SpamNote />
        {!emailChanged && !account.email_verified && (
          <p className="mt-2 text-xs text-amber-800">
            This email is not confirmed yet.{" "}
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                run(async () => {
                  await api.requestVerification(account.email, "customer");
                  return `We sent a link to ${account.email}.`;
                })
              }
              className="py-1 font-semibold text-blue-600 hover:underline disabled:opacity-60"
            >
              Send me a link
            </button>
          </p>
        )}
      </div>
      {emailChanged && (
        <Field
          label="Current password"
          hint="Needed to change your email. You will sign in with the new address from now on."
        >
          <PasswordInput
            required
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
          />
        </Field>
      )}
      {note && <FormNote tone={note.tone}>{note.text}</FormNote>}
      <button type="submit" disabled={pending} className={SAVE}>
        {pending ? "Please wait..." : "Save changes"}
      </button>
    </form>
  );
}

function PasswordForm({
  save,
}: {
  save: (changes: CustomerUpdate) => Promise<CustomerProfileHint>;
}) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [pending, setPending] = useState(false);
  const [note, setNote] = useState<Note>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setNote(null);
    try {
      await save({ current_password: current, new_password: next });
      setCurrent("");
      setNext("");
      setNote({ tone: "success", text: "Your password is changed." });
    } catch (caught) {
      setNote({ tone: "error", text: problem(caught) });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className={`${CARD} space-y-4`}>
      <h2 className="text-lg font-bold text-slate-900">Change password</h2>
      <Field label="Current password">
        <PasswordInput
          required
          value={current}
          onChange={setCurrent}
          autoComplete="current-password"
        />
      </Field>
      <Field label="New password" hint="At least 8 characters.">
        <PasswordInput
          required
          minLength={8}
          value={next}
          onChange={setNext}
          autoComplete="new-password"
        />
      </Field>
      {note && <FormNote tone={note.tone}>{note.text}</FormNote>}
      <button type="submit" disabled={pending} className={SAVE}>
        {pending ? "Please wait..." : "Change password"}
      </button>
    </form>
  );
}
