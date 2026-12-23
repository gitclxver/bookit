"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { api } from "@/lib/api";
import { readCache, writeCache } from "@/lib/swr-cache";
import type { ProviderCard } from "@/types/api";

const clean = (value: string) => value.trim().replace(/^@/, "").toLowerCase();

const CACHE_KEY = "providers";
const DAY = 24 * 60 * 60_000;
const MAX_RESULTS = 8;

const compact = (value: string) =>
  value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

function editDistance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    row = next;
  }
  return row[b.length];
}

function score(term: string, provider: ProviderCard) {
  const username = compact(provider.username);
  const name = compact(provider.business_name);
  if (username === term) return 5;
  if (username.startsWith(term)) return 4;
  if (name.startsWith(term)) return 3;
  if (username.includes(term) || name.includes(term)) return 2;
  if (term.length < 3) return 0;

  const words = provider.business_name.split(/\s+/).map(compact);
  const closest = Math.max(
    ...[username, name, ...words]
      .filter(Boolean)
      .flatMap((word) => [word, word.slice(0, term.length)])
      .map(
        (word) =>
          1 - editDistance(term, word) / Math.max(term.length, word.length),
      ),
  );
  return closest >= 0.5 ? closest : 0;
}

function findProviders(providers: ProviderCard[], value: string) {
  const term = compact(value);
  if (!term) return [];
  return providers
    .map((provider) => ({ provider, score: score(term, provider) }))
    .filter((match) => match.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_RESULTS)
    .map((match) => match.provider);
}

export default function ProviderSearch({
  value,
  onChange,
  onSelect,
  pending,
  actionLabel = "View availability",
}: {
  value: string;
  onChange: (value: string) => void;
  onSelect: (username: string) => void;
  pending: boolean;
  actionLabel?: string;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [providers, setProviders] = useState<ProviderCard[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const term = clean(value);
  const items = useMemo(
    () => findProviders(providers ?? [], term),
    [providers, term],
  );
  const expanded = open && term !== "";

  useEffect(() => {
    let current = true;
    Promise.resolve()
      .then(() => {
        const cached = readCache<ProviderCard[]>(CACHE_KEY, DAY);
        if (current && cached) setProviders(cached);
        return api.allProviders();
      })
      .then((fresh) => {
        writeCache(CACHE_KEY, fresh);
        if (!current) return;
        setProviders(fresh);
        setFailed(false);
      })
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [attempt]);

  function choose(username: string) {
    setOpen(false);
    setActive(-1);
    onSelect(username);
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!term) return;
    const picked = expanded ? items[active] : undefined;
    choose((picked ?? items[0])?.username ?? term);
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "Escape") setOpen(false);
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    if (items.length === 0) return;
    event.preventDefault();
    setOpen(true);
    const step = event.key === "ArrowDown" ? 1 : -1;
    setActive((i) =>
      i < 0 && step < 0
        ? items.length - 1
        : (i + step + items.length) % items.length,
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
      <div
        className="relative flex-1"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget))
            setOpen(false);
        }}
      >
        <Search
          size={18}
          className="absolute left-5 top-1/2 -translate-y-1/2 text-blue-600"
        />
        <input
          role="combobox"
          aria-label="Search for a provider"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={listId}
          aria-activedescendant={
            expanded && active >= 0 ? `${listId}-${active}` : undefined
          }
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={60}
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onFocus={() => {
            setOpen(true);
            if (failed) setAttempt((n) => n + 1);
          }}
          onKeyDown={onKeyDown}
          placeholder="Search by username or business name"
          className="h-14 w-full rounded-full border border-slate-200 bg-surface pl-12 pr-5 text-base text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 sm:text-sm"
        />

        {expanded && (
          <div className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-3xl border border-slate-200 bg-surface p-2 shadow-[0_24px_60px_-20px_rgba(30,18,72,.3)]">
            <ul
              id={listId}
              role="listbox"
              aria-label="Matching providers"
              className="max-h-80 overflow-y-auto"
            >
              {items.map((item, i) => (
                <li
                  key={item.username}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseMove={() => setActive(i)}
                  onClick={() => choose(item.username)}
                  className={`flex cursor-pointer items-center gap-3 rounded-2xl p-3 ${i === active ? "bg-slate-100" : ""}`}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-blush-200 text-sm font-bold uppercase text-white">
                    {item.business_name[0]}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold text-slate-900">
                      {item.business_name}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      @{item.username}
                      {item.location ? ` · ${item.location}` : ""}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            {items.length === 0 && (
              <p role="status" className="px-3 py-4 text-sm text-slate-500">
                {providers
                  ? "No providers match that name."
                  : failed
                    ? "Search is unavailable right now. You can still enter an exact username."
                    : "Loading providers..."}
              </p>
            )}
          </div>
        )}
      </div>
      <button
        type="submit"
        disabled={pending || !term}
        className="h-14 rounded-full bg-blue-600 px-7 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-300"
      >
        {pending ? "Loading..." : actionLabel}
      </button>
    </form>
  );
}
