"use client";

import { useEffect, useState } from "react";
import { CalendarRange, Pencil, Plus, Repeat, Tag, Trash2, Users } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { applyDiscount, discountRule } from "@/lib/booking-rules";
import { money } from "@/lib/format";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import Modal from "@/components/ui/modal";
import type { Discount, Service } from "@/types/api";
import { TextInput } from "@/components/ui/text-input";
import Select from "@/components/ui/select";
import NumberInput from "@/components/ui/number-input";

const fieldClass =
  "w-full rounded-xl border border-slate-200 bg-surface px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10";

const TYPES = [
  { id: "group", label: "Group", hint: "Several people, one visit", Icon: Users, name: "Group discount" },
  { id: "sessions", label: "Several sessions", hint: "Weekly visits booked together", Icon: Repeat, name: "Session package" },
  { id: "monthly", label: "Monthly", hint: "4 weekly sessions", Icon: CalendarRange, name: "Monthly plan" },
] as const;

type TypeId = (typeof TYPES)[number]["id"];

const MAX_SESSIONS = 12;
const blank = {
  id: null as number | null,
  type: "group" as TypeId,
  name: "Group discount",
  serviceId: "",
  min: "3",
  max: "10",
  percent: "10",
  active: true,
};

export default function Discounts({
  token,
  services,
  currency,
}: {
  token: string;
  services: Service[];
  currency: string;
}) {
  const [items, setItems] = useState<Discount[]>([]);
  const [form, setForm] = useState<typeof blank | null>(null);
  const [removing, setRemoving] = useState<Discount | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api
      .discounts(token)
      .then((next) => active && setItems(next))
      .catch(() => active && setError("Could not load your discounts."));
    return () => {
      active = false;
    };
  }, [token]);

  const say = (caught: unknown, fallback: string) =>
    setError(caught instanceof ApiError ? caught.message : fallback);

  function edit(item: Discount) {
    setError("");
    setForm({
      id: item.id,
      type: item.kind === "GROUP" ? "group" : item.min_quantity === 4 ? "monthly" : "sessions",
      name: item.name,
      serviceId: item.service_id ? String(item.service_id) : "",
      min: String(item.min_quantity),
      max: String(item.max_quantity),
      percent: String(item.percent),
      active: item.is_active,
    });
  }

  function pickType(type: TypeId) {
    if (!form) return;
    const untouched = TYPES.some((item) => item.name === form.name);
    setForm({
      ...form,
      type,
      min: type === "group" ? "3" : "4",
      max: type === "group" ? "10" : String(MAX_SESSIONS),
      name: untouched ? TYPES.find((item) => item.id === type)!.name : form.name,
    });
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form) return;
    setPending(true);
    setError("");
    const body = {
      name: form.name.trim(),
      kind: form.type === "group" ? ("GROUP" as const) : ("SESSIONS" as const),
      service_id: form.serviceId ? Number(form.serviceId) : null,
      min_quantity: Number(form.min),
      max_quantity: form.type === "group" ? Number(form.max) : MAX_SESSIONS,
      percent: Number(form.percent),
      is_active: form.active,
    };
    try {
      const saved = await api.saveDiscount(token, form.id, body);
      setItems((list) =>
        form.id
          ? list.map((item) => (item.id === saved.id ? saved : item))
          : [...list, saved],
      );
      setForm(null);
    } catch (caught) {
      say(caught, "Could not save the discount.");
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    if (!removing) return;
    setPending(true);
    setError("");
    try {
      await api.deleteDiscount(token, removing.id);
      setItems((list) => list.filter((item) => item.id !== removing.id));
    } catch (caught) {
      say(caught, "Could not remove the discount.");
    } finally {
      setRemoving(null);
      setPending(false);
    }
  }

  const example =
    services.find((item) => String(item.id) === form?.serviceId) ?? services[0];
  const count = Number(form?.min) || 0;
  const full = example ? Number(example.price) * count : 0;

  return (
    <section
      data-tour="discounts"
      className="rounded-2xl border border-slate-200 bg-surface p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Discounts</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Taken off automatically when a customer books enough people or
            sessions.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError("");
            setForm(blank);
          }}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-4 py-2.5 text-sm font-semibold text-blue-600 hover:bg-blue-50"
        >
          <Plus size={16} />
          Add discount
        </button>
      </div>

      {error && !form && (
        <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {items.length > 0 && (
        <ul className="mt-4 grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {items.map((item) => (
            <li
              key={item.id}
              className={`flex items-center gap-3 rounded-2xl bg-slate-50 p-3 ${item.is_active ? "" : "opacity-60"}`}
            >
              <span className="flex h-12 w-14 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-sm font-bold text-blue-700">
                {item.percent}%
              </span>
              <span className="min-w-0 flex-1">
                <strong className="block truncate text-sm text-slate-900">
                  {item.name}
                  {!item.is_active && " (off)"}
                </strong>
                <span className="block text-xs text-slate-500">
                  {discountRule(item)},{" "}
                  {services.find((s) => s.id === item.service_id)?.name ??
                    "all services"}
                </span>
              </span>
              <button
                type="button"
                aria-label={`Edit ${item.name}`}
                onClick={() => edit(item)}
                className="rounded-lg p-2.5 text-slate-500 hover:bg-surface hover:text-slate-900"
              >
                <Pencil size={16} />
              </button>
              <button
                type="button"
                aria-label={`Remove ${item.name}`}
                onClick={() => setRemoving(item)}
                className="rounded-lg p-2.5 text-slate-500 hover:bg-surface hover:text-red-700"
              >
                <Trash2 size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={form !== null}
        onClose={() => setForm(null)}
        title={form?.id ? "Edit discount" : "Add discount"}
        subtitle="If a booking earns more than one, the customer gets the biggest."
        icon={Tag}
        size="md"
      >
        {form && (
          <form onSubmit={save} className="space-y-4">
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Discount type">
              {TYPES.map(({ id, label, hint, Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={form.type === id}
                  onClick={() => pickType(id)}
                  className={`rounded-2xl border p-3 text-left transition ${form.type === id ? "border-blue-600 bg-blue-50" : "border-slate-200 hover:border-blue-300"}`}
                >
                  <Icon size={18} className="text-blue-600" />
                  <span className="mt-2 block text-sm font-semibold text-slate-900">
                    {label}
                  </span>
                  <span className="mt-0.5 hidden text-xs text-slate-500 sm:block">
                    {hint}
                  </span>
                </button>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium text-slate-700">
                Name customers see
                <TextInput
                  kind="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className={`mt-1.5 ${fieldClass}`}
                />
              </label>
              <div className="block text-sm font-medium text-slate-700">
                Applies to
                <Select
                  label="Applies to"
                  value={form.serviceId}
                  onChange={(serviceId) => setForm({ ...form, serviceId })}
                  className="mt-1.5"
                  options={[
                    { value: "", label: "All services" },
                    ...services.map((item) => ({
                      value: String(item.id),
                      label: item.name,
                    })),
                  ]}
                />
              </div>
              {form.type !== "monthly" && (
                <label className="block text-sm font-medium text-slate-700">
                  {form.type === "group" ? "People needed" : "Sessions needed"}
                  <NumberInput

                    required
                    min={2}
                    max={form.type === "group" ? 100 : MAX_SESSIONS}
                    value={form.min}
                    onChange={(e) => setForm({ ...form, min: e.target.value })}
                    className={`mt-1.5 ${fieldClass}`}
                  />
                </label>
              )}
              {form.type === "group" && (
                <label className="block text-sm font-medium text-slate-700">
                  Largest group you take
                  <NumberInput

                    required
                    min={Math.max(2, count)}
                    max={100}
                    value={form.max}
                    onChange={(e) => setForm({ ...form, max: e.target.value })}
                    className={`mt-1.5 ${fieldClass}`}
                  />
                </label>
              )}
              <label className="block text-sm font-medium text-slate-700">
                Percent off
                <NumberInput

                  required
                  min={1}
                  max={90}
                  value={form.percent}
                  onChange={(e) => setForm({ ...form, percent: e.target.value })}
                  className={`mt-1.5 ${fieldClass}`}
                />
              </label>
            </div>

            {example && count >= 2 && (
              <p className="rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-900">
                {example.name} for {count}{" "}
                {form.type === "group" ? "people" : "sessions"}:{" "}
                <strong>
                  {money(applyDiscount(full, Number(form.percent) || 0).total, currency)}
                </strong>{" "}
                instead of {money(full, currency)}.
                {form.type === "group" && " Your price is charged per person."}
              </p>
            )}

            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm({ ...form, active: e.target.checked })}
                className="h-4 w-4 accent-blue-600"
              />
              Offer this discount now
            </label>

            {error && (
              <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={pending}
              className="w-full rounded-full bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {pending ? "Saving..." : "Save discount"}
            </button>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={removing !== null}
        title={`Remove "${removing?.name ?? ""}"?`}
        description="New bookings will not get it. Bookings already made keep their price."
        confirmLabel="Remove discount"
        tone="danger"
        pending={pending}
        onConfirm={remove}
        onCancel={() => setRemoving(null)}
      />
    </section>
  );
}
