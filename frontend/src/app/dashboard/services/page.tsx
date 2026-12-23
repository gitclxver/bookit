"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Banknote,
  BriefcaseBusiness,
  Clock,
  Pencil,
  Plus,
  Power,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { formatDuration, money } from "@/lib/format";
import { useAuth } from "@/components/dashboard/auth-provider";
import Discounts from "@/components/dashboard/discounts";
import BrandLoader from "@/components/ui/brand-loader";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import DurationInput from "@/components/ui/duration-input";
import Modal from "@/components/ui/modal";
import type { DepositType, Service } from "@/types/api";
import { TextArea, TextInput } from "@/components/ui/text-input";

const fieldClass =
  "w-full rounded-xl border border-slate-200 bg-surface px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10";

const DURATION_STEPS = [10, 15, 20, 30, 45, 60, 90, 120];

const blankForm = {
  name: "",
  description: "",
  pricing_type: "HOURLY" as "HOURLY" | "FIXED",
  price: "150",
  duration_minutes: 60,
  duration_step_minutes: 30,
  flexible_duration: true,
  max_duration_minutes: 0,
  is_active: true,
};

// Defaults used when a provider has no default booking rule yet, or when the
// provider enables an override but hasn't filled in every field.
const DEFAULT_RULE: RuleOverrideForm = {
  deposit_type: "PERCENT",
  deposit_percent: 0,
  deposit_amount: null,
  min_notice_hours: 2,
  max_advance_days: 60,
  payment_window_minutes: 30,
  cancellation_notice_hours: 24,
};

type RuleOverrideForm = {
  deposit_type: DepositType;
  deposit_percent: number;
  deposit_amount: string | number | null;
  min_notice_hours: number;
  max_advance_days: number;
  payment_window_minutes: number;
  cancellation_notice_hours: number;
};

type ServiceForm = typeof blankForm & {
  // null = "use provider default"; object = custom override
  rule_override: RuleOverrideForm | null;
};

export default function ServicesPage() {
  const { token, provider } = useAuth();
  const [services, setServices] = useState<Service[] | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Service | null>(null);
  const [form, setForm] = useState<ServiceForm>({
    ...blankForm,
    rule_override: null,
  });
  const [pending, setPending] = useState(false);
  const [toggleTarget, setToggleTarget] = useState<Service | null>(null);
  const [togglePending, setTogglePending] = useState(false);

  useEffect(() => {
    if (!token) return;
    let active = true;
    api
      .services(token)
      .then((next) => {
        if (active) setServices(next);
      })
      .catch((caught) => {
        if (!active) return;
        setError(
          caught instanceof ApiError
            ? caught.message
            : "Could not load services.",
        );
        setServices([]);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const filtered = useMemo(() => {
    const term = search.toLowerCase();
    return (services ?? []).filter(
      (service) =>
        service.name.toLowerCase().includes(term) ||
        (service.description ?? "").toLowerCase().includes(term),
    );
  }, [services, search]);

  function openCreate() {
    setEditing(null);
    setForm({ ...blankForm, rule_override: null });
    setError("");
    setShowModal(true);
  }

  function openEdit(service: Service) {
    setEditing(service);
    setForm({
      name: service.name,
      description: service.description ?? "",
      pricing_type: service.pricing_type,
      price: String(service.price),
      duration_minutes: service.duration_minutes,
      duration_step_minutes: service.duration_step_minutes,
      flexible_duration: service.flexible_duration,
      max_duration_minutes: service.max_duration_minutes ?? 0,
      is_active: service.is_active,
      rule_override: service.rule_override
        ? {
            deposit_type: service.rule_override.deposit_type,
            deposit_percent: service.rule_override.deposit_percent,
            deposit_amount: service.rule_override.deposit_amount,
            min_notice_hours: service.rule_override.min_notice_hours,
            max_advance_days: service.rule_override.max_advance_days,
            payment_window_minutes:
              service.rule_override.payment_window_minutes,
            cancellation_notice_hours:
              service.rule_override.cancellation_notice_hours,
          }
        : null,
    });
    setError("");
    setShowModal(true);
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    if (form.duration_minutes < 5) {
      setError("Set a length of at least 5 minutes.");
      return;
    }
    if (form.flexible_duration) {
      const longest = form.max_duration_minutes;
      if (!longest && form.pricing_type === "FIXED") {
        setError("Set the longest booking, because the price stays the same.");
        return;
      }
      if (longest && longest < form.duration_minutes) {
        setError("The longest booking can't be shorter than the usual length.");
        return;
      }
    }
    setPending(true);
    setError("");

    // ---------- Branch 1: editing + removing an existing override ----------
    // Use the dedicated DELETE endpoint for clearing the override first,
    // then only PATCH scalar fields. This keeps the "clear override" semantic
    // explicit and avoids sending clear_rule_override through a generic PATCH.
    const removingOverride =
      editing !== null &&
      editing.rule_override !== null &&
      form.rule_override === null;

    const scalarPayload = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      pricing_type: form.pricing_type,
      price: Number(form.price),
      duration_minutes: form.duration_minutes,
      duration_step_minutes: form.duration_step_minutes,
      flexible_duration: form.flexible_duration,
      max_duration_minutes: form.max_duration_minutes || null,
      is_active: form.is_active,
    };

    try {
      if (editing && removingOverride) {
        // (a) clear the override via its dedicated endpoint
        await api.clearServiceRuleOverride(token, editing.id);
        // (b) update the scalar fields of the service
        const updated = await api.updateService(
          token,
          editing.id,
          scalarPayload,
        );
        setServices((current) =>
          (current ?? []).map((service) =>
            service.id === updated.id ? updated : service,
          ),
        );
      } else {
        // Normal create/update path — always carry the override state.
        const payload = {
          ...scalarPayload,
          rule_override: form.rule_override,
        };

        if (editing) {
          const updated = await api.updateService(token, editing.id, payload);
          setServices((current) =>
            (current ?? []).map((service) =>
              service.id === updated.id ? updated : service,
            ),
          );
        } else {
          const created = await api.createService(token, payload);
          setServices((current) => [...(current ?? []), created]);
        }
      }
      setShowModal(false);
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Could not save the service.",
      );
    } finally {
      setPending(false);
    }
  }

  async function confirmToggleService() {
    if (!token || !toggleTarget) return;
    setTogglePending(true);
    setError("");
    try {
      const updated = await api.updateService(token, toggleTarget.id, {
        is_active: !toggleTarget.is_active,
      });
      setServices((current) =>
        (current ?? []).map((item) =>
          item.id === updated.id ? updated : item,
        ),
      );
      setToggleTarget(null);
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.message
          : "Could not update the service.",
      );
      setToggleTarget(null);
    } finally {
      setTogglePending(false);
    }
  }

  function toggleRuleOverride(enabled: boolean) {
    setForm((prev) => ({
      ...prev,
      rule_override: enabled ? { ...DEFAULT_RULE } : null,
    }));
  }

  function updateRuleField<K extends keyof RuleOverrideForm>(
    key: K,
    value: RuleOverrideForm[K],
  ) {
    setForm((prev) =>
      prev.rule_override
        ? {
            ...prev,
            rule_override: { ...prev.rule_override, [key]: value },
          }
        : prev,
    );
  }

  function setOverrideDepositType(type: DepositType) {
    setForm((prev) =>
      prev.rule_override
        ? {
            ...prev,
            rule_override: {
              ...prev.rule_override,
              deposit_type: type,
              // Normalise the inactive side so the payload is consistent.
              deposit_percent:
                type === "PERCENT" ? prev.rule_override.deposit_percent : 0,
              deposit_amount:
                type === "FIXED" ? prev.rule_override.deposit_amount : null,
            },
          }
        : prev,
    );
  }

  if (!provider || services === null) {
    return <BrandLoader inline />;
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl lg:text-3xl">
            Services
          </h1>
          <p className="mt-1 hidden text-sm text-slate-500 sm:block">
            Manage the services offered by {provider.business_name}.
          </p>
        </div>
        <button
          type="button"
          data-tour="add-service"
          onClick={openCreate}
          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 sm:w-auto"
        >
          <Plus size={18} />
          Add service
        </button>
      </div>

      {error && !showModal && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="relative max-w-md">
        <Search
          size={18}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
        />
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search services..."
          className="w-full rounded-xl border border-slate-200 bg-surface py-3 pl-10 pr-4 text-sm outline-none focus:border-blue-500"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3 min-[1800px]:grid-cols-4">
        {filtered.map((service) => (
          <div
            key={service.id}
            className="rounded-2xl border border-slate-200 bg-surface p-4 transition hover:border-slate-300 sm:p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="truncate font-semibold text-slate-900">
                  {service.name}
                </h2>
                <div className="mt-2 flex flex-wrap gap-2">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                      service.is_active
                        ? "bg-green-50 text-green-700"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {service.is_active ? "Active" : "Inactive"}
                  </span>
                  {service.rule_override && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
                      <SlidersHorizontal size={11} />
                      Custom rules
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => openEdit(service)}
                title="Edit service"
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <Pencil size={17} />
              </button>
            </div>

            <p className="mt-4 min-h-10 text-sm leading-6 text-slate-500">
              {service.description || "No description provided."}
            </p>

            <div className="mt-5 flex flex-wrap gap-4 border-t border-slate-100 pt-5">
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <Clock size={16} className="text-slate-400" />
                {formatDuration(service.duration_minutes)}
                {service.flexible_duration &&
                  `, in steps of ${formatDuration(service.duration_step_minutes)}${service.max_duration_minutes ? `, up to ${formatDuration(service.max_duration_minutes)}` : ""}`}
              </div>
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <Banknote size={16} className="text-slate-400" />
                {service.pricing_type === "HOURLY" ? "Hourly" : "Fixed"}
              </div>
            </div>

            <div className="mt-5 flex items-end justify-between border-t border-slate-100 pt-5">
              <div>
                <p className="text-xs text-slate-400">
                  {service.pricing_type === "HOURLY"
                    ? "Price per hour"
                    : "Fixed price"}
                </p>
                <p className="mt-1 text-xl font-bold text-slate-900">
                  {money(service.price, provider.currency)}
                </p>
                {service.resolved_deposit && (
                  <p className="mt-1 text-xs text-slate-500">
                    Deposit:{" "}
                    {money(service.resolved_deposit, provider.currency)}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setToggleTarget(service)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  service.is_active
                    ? "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    : "bg-green-50 text-green-700 hover:bg-green-100"
                }`}
              >
                <Power size={14} />
                {service.is_active ? "Deactivate" : "Activate"}
              </button>
            </div>
          </div>
        ))}

        {filtered.length === 0 && (
          <div className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-surface px-6 py-14 text-center">
            <p className="font-medium text-slate-700">No services found</p>
            <p className="mt-1 text-sm text-slate-500">
              Add a service to start accepting bookings.
            </p>
          </div>
        )}
      </div>

      {token && services.length > 0 && (
        <Discounts
          token={token}
          services={services}
          currency={provider.currency}
        />
      )}

      {/* Wide lively Create/Edit Service Modal */}
      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? "Edit service" : "Create service"}
        subtitle={`This service belongs to ${provider.business_name}.`}
        icon={BriefcaseBusiness}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Service name *
              </label>
              <TextInput
                kind="text"
                required
                minLength={2}
                value={form.name}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, name: event.target.value }))
                }
                placeholder="e.g. One-on-One Consultation"
                className={fieldClass}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Pricing type
              </label>
              <select
                value={form.pricing_type}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    pricing_type: event.target.value as "HOURLY" | "FIXED",
                    flexible_duration: event.target.value === "HOURLY",
                  }))
                }
                className={fieldClass}
              >
                <option value="HOURLY">Hourly</option>
                <option value="FIXED">Fixed price</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Price ({provider.currency}) *
              </label>
              <input
                required
                type="number"
                min="0.01"
                step="0.01"
                value={form.price}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, price: event.target.value }))
                }
                className={fieldClass}
              />
            </div>

            <div>
              <DurationInput
                label={
                  form.flexible_duration ? "Usual length *" : "Length *"
                }
                value={form.duration_minutes}
                onChange={(duration_minutes) =>
                  setForm((prev) => ({ ...prev, duration_minutes }))
                }
              />
            </div>

            <div className="flex items-end">
              <label className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                <input
                  type="checkbox"
                  checked={form.flexible_duration}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      flexible_duration: event.target.checked,
                    }))
                  }
                  className="h-4 w-4 shrink-0 accent-blue-600"
                />
                <span className="text-sm font-medium text-slate-700">
                  Customers can change the length
                </span>
              </label>
            </div>

            {form.flexible_duration && (
              <div>
                <DurationInput
                  label={
                    form.pricing_type === "FIXED"
                      ? "Longest booking *"
                      : "Longest booking"
                  }
                  value={form.max_duration_minutes}
                  onChange={(max_duration_minutes) =>
                    setForm((prev) => ({ ...prev, max_duration_minutes }))
                  }
                />
                <p className="mt-1.5 text-xs text-slate-500">
                  {form.pricing_type === "FIXED"
                    ? "The price stays the same for any length."
                    : "Leave at 0 for no limit."}
                </p>
              </div>
            )}

            {form.flexible_duration && (
              <div>
                <label
                  htmlFor="duration-step"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Customers can add or remove
                </label>
                <select
                  id="duration-step"
                  value={form.duration_step_minutes}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      duration_step_minutes: Number(event.target.value),
                    }))
                  }
                  className={fieldClass}
                >
                  {[
                    ...new Set([...DURATION_STEPS, form.duration_step_minutes]),
                  ].map((step) => (
                    <option key={step} value={step}>
                      {formatDuration(step)} at a time
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-end">
              <label className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      is_active: event.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-blue-600"
                />
                <span className="text-sm font-medium text-slate-700">
                  Active &amp; bookable
                </span>
              </label>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Description
              </label>
              <TextArea
                rows={3}
                value={form.description}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    description: event.target.value,
                  }))
                }
                placeholder="Describe what customers get during this session..."
                className="w-full resize-none rounded-xl border border-slate-200 bg-surface px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
              />
            </div>

            {/* ----- Booking rule override ----- */}
            <div className="sm:col-span-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <label className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={form.rule_override !== null}
                    onChange={(event) =>
                      toggleRuleOverride(event.target.checked)
                    }
                    className="mt-0.5 h-4 w-4 accent-blue-600"
                  />
                  <div>
                    <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-700">
                      <SlidersHorizontal size={14} />
                      Use custom booking rules for this service
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-500">
                      Overrides your provider-wide defaults for this service
                      only. Leave unchecked to inherit the defaults.
                    </span>
                  </div>
                </label>

                {form.rule_override && (
                  <div className="mt-4 grid gap-4 border-t border-slate-200 pt-4 sm:grid-cols-2">
                    {/* Deposit type toggle */}
                    <div className="sm:col-span-2">
                      <label className="mb-1.5 block text-sm font-medium text-slate-700">
                        Deposit type
                      </label>
                      <div className="flex gap-2">
                        {(["PERCENT", "FIXED"] as DepositType[]).map((type) => {
                          const active =
                            form.rule_override?.deposit_type === type;
                          return (
                            <button
                              key={type}
                              type="button"
                              onClick={() => setOverrideDepositType(type)}
                              className={`flex-1 rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                                active
                                  ? "border-blue-500 bg-blue-50 text-blue-700"
                                  : "border-slate-200 bg-surface text-slate-600 hover:bg-slate-50"
                              }`}
                            >
                              {type === "PERCENT"
                                ? "Percentage"
                                : "Fixed amount"}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Conditional deposit value */}
                    {form.rule_override.deposit_type === "PERCENT" ? (
                      <RuleNumberField
                        label="Deposit (%)"
                        value={form.rule_override.deposit_percent}
                        onChange={(value) =>
                          updateRuleField("deposit_percent", value)
                        }
                        min={0}
                        max={100}
                      />
                    ) : (
                      <div>
                        <label className="mb-1.5 block text-sm font-medium text-slate-700">
                          Deposit amount ({provider.currency})
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={form.rule_override.deposit_amount ?? ""}
                          onChange={(event) =>
                            updateRuleField(
                              "deposit_amount",
                              event.target.value === ""
                                ? null
                                : event.target.value,
                            )
                          }
                          placeholder="e.g. 50"
                          className={fieldClass}
                        />
                      </div>
                    )}

                    <RuleNumberField
                      label="Minimum notice (hours)"
                      value={form.rule_override.min_notice_hours}
                      onChange={(value) =>
                        updateRuleField("min_notice_hours", value)
                      }
                      min={0}
                    />
                    <RuleNumberField
                      label="Maximum advance (days)"
                      value={form.rule_override.max_advance_days}
                      onChange={(value) =>
                        updateRuleField("max_advance_days", value)
                      }
                      min={1}
                    />
                    <RuleNumberField
                      label="Payment window (minutes)"
                      value={form.rule_override.payment_window_minutes}
                      onChange={(value) =>
                        updateRuleField("payment_window_minutes", value)
                      }
                      min={1}
                    />
                    <RuleNumberField
                      label="Cancellation notice (hours)"
                      value={form.rule_override.cancellation_notice_hours}
                      onChange={(value) =>
                        updateRuleField("cancellation_notice_hours", value)
                      }
                      min={0}
                    />
                  </div>
                )}
              </div>
            </div>
            {/* ----- /Booking rule override ----- */}
          </div>

          {error && showModal && (
            <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </p>
          )}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="rounded-full border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={pending}
              className="rounded-full bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {pending
                ? "Saving..."
                : editing
                  ? "Save changes"
                  : "Create service"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={toggleTarget !== null}
        title={
          toggleTarget?.is_active
            ? `Deactivate "${toggleTarget.name}"?`
            : `Activate "${toggleTarget?.name ?? ""}"?`
        }
        description={
          toggleTarget?.is_active
            ? "Customers will no longer see this service when creating new bookings."
            : "This service will become visible and bookable on your public booking page."
        }
        confirmLabel={toggleTarget?.is_active ? "Deactivate" : "Activate"}
        tone={toggleTarget?.is_active ? "warning" : "success"}
        pending={togglePending}
        onConfirm={confirmToggleService}
        onCancel={() => setToggleTarget(null)}
      />
    </div>
  );
}

// Small reusable numeric field used inside the override section.
function RuleNumberField({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
      </label>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className={fieldClass}
      />
    </div>
  );
}
